package cc.betteradmin.users;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.jooq.DSLContext;
import org.jooq.OrderField;
import org.springframework.dao.DataAccessException;
import org.jooq.impl.DSL;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import cc.betteradmin.common.ApiError;
import cc.betteradmin.common.BusinessException;
import cc.betteradmin.common.Emails;
import cc.betteradmin.common.Ids;
import cc.betteradmin.common.PgErrors;
import cc.betteradmin.common.PasswordPolicy;
import cc.betteradmin.common.Permissions;
import cc.betteradmin.common.RequestBodies;
import cc.betteradmin.common.org.OrgViews;
import cc.betteradmin.jooq.tables.Depts;
import cc.betteradmin.jooq.tables.Posts;
import cc.betteradmin.jooq.tables.RefreshTokens;
import cc.betteradmin.jooq.tables.RoleMenus;
import cc.betteradmin.jooq.tables.Roles;
import cc.betteradmin.jooq.tables.UserPosts;
import cc.betteradmin.jooq.tables.UserRoles;
import cc.betteradmin.jooq.tables.Users;
import cc.betteradmin.logs.LogsWriter;
import cc.betteradmin.model.AuthUser;
import cc.betteradmin.model.User;
import cc.betteradmin.model.UserPostSummary;
import cc.betteradmin.model.UserRoleSummary;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 用户领域服务——与 Nest 的 modules/users/users.service.ts 同逻辑。
 *
 * 保护码族（v1.4.6）：SELF_OPERATION_FORBIDDEN（400）→ ADMIN_USER_PROTECTED（403）→
 * SUPER_ADMIN_USER_PROTECTED（403，操作者同为超管豁免）；super_admin 绑定不变量
 * （v1.9.0）：移除绑定前锁 super_admin 角色行，校验除目标外仍有启用中的超管。
 *
 * 字段更新语义（openApiNullable=false 的简化，契约测试逐例验证过）：
 * 可空字段 null = 清空；不可空字段 null = 保持；roleIds / postIds 为 null = 不修改。
 */
@Service
public class UsersService {

	private static final Logger log = LoggerFactory.getLogger(UsersService.class);
	private static final Users USERS = Users.USERS;
	private static final UserRoles USER_ROLES = UserRoles.USER_ROLES;
	private static final Roles ROLES = Roles.ROLES;
	private static final RefreshTokens REFRESH_TOKENS = RefreshTokens.REFRESH_TOKENS;
	private static final RoleMenus ROLE_MENUS = RoleMenus.ROLE_MENUS;
	private static final UserPosts USER_POSTS = UserPosts.USER_POSTS;
	private static final Posts POSTS = Posts.POSTS;
	private static final Depts DEPTS = Depts.DEPTS;

	/** 内置管理员用户名（seed 固定创建） */
	private static final String ADMIN_USERNAME = "admin";

	private final DSLContext dsl;
	private final OrgViews orgViews;
	private final LogsWriter logsWriter;
	private final ObjectMapper objectMapper = new ObjectMapper();
	private final PasswordEncoder encoder;

	public UsersService(DSLContext dsl, OrgViews orgViews,
			LogsWriter logsWriter, PasswordEncoder encoder) {
		this.dsl = dsl;
		this.orgViews = orgViews;
		this.logsWriter = logsWriter;
		this.encoder = encoder;
	}

	/* ------------------------------------------------------------------ */
	/* 视图组装                                                            */
	/* ------------------------------------------------------------------ */

	private User toView(cc.betteradmin.jooq.tables.records.UsersRecord row,
			String deptName, List<UserPostSummary> posts, List<UserRoleSummary> roles) {
		User view = new User();
		view.setId(row.getId());
		view.setUsername(row.getUsername());
		view.setEmail(row.getEmail());
		view.setDisplayName(row.getDisplayName());
		view.setAvatar(row.getAvatar());
		view.setPhone(row.getPhone());
		view.setTags(row.getTags() == null ? null : List.of(row.getTags()));
		view.setWebsite(row.getWebsite());
		view.setGithubUsername(row.getGithubUsername());
		view.setxUsername(row.getXUsername());
		view.setStatus(User.StatusEnum.fromValue(row.getStatus()));
		view.setDeptId(row.getDeptId());
		view.setDeptName(deptName);
		view.setEmployeeNo(row.getEmployeeNo());
		view.setEntryDate(row.getEntryDate());
		view.setEmploymentStatus(OrgViews.normalizeEmploymentStatus(row.getEmploymentStatus())
				.equals("resigned") ? User.EmploymentStatusEnum.RESIGNED : User.EmploymentStatusEnum.EMPLOYED);
		view.setGender(row.getGender() == null ? null
				: "female".equals(row.getGender()) ? User.GenderEnum.FEMALE : User.GenderEnum.MALE);
		view.setRoles(roles);
		view.setPosts(posts);
		view.setCreatedAt(row.getCreatedAt());
		view.setUpdatedAt(row.getUpdatedAt());
		view.setLastLoginAt(row.getLastLoginAt());
		return view;
	}

	/** 批量查询 userIds 的角色关联（user_roles → roles；sort 大在前，名称字母序兜底）。 */
	private Map<String, List<UserRoleSummary>> loadRoles(List<String> userIds) {
		Map<String, List<UserRoleSummary>> map = new HashMap<>();
		if (userIds.isEmpty()) {
			return map;
		}
		var rows = dsl.select(USER_ROLES.USER_ID, ROLES.ID, ROLES.NAME, ROLES.CODE)
				.from(USER_ROLES)
				.join(ROLES).on(USER_ROLES.ROLE_ID.eq(ROLES.ID))
				.where(USER_ROLES.USER_ID.in(userIds))
				.orderBy(ROLES.SORT.desc(), ROLES.NAME.asc())
				.fetch();
		for (var row : rows) {
			map.computeIfAbsent(row.value1(), k -> new ArrayList<>())
					.add(new UserRoleSummary().id(row.value2()).name(row.value3()).code(row.value4()));
		}
		return map;
	}

	/** 批量查询 userIds 的岗位关联（user_posts → posts 未删除；主岗在前，岗位名序兜底）。 */
	private Map<String, List<UserPostSummary>> loadPosts(List<String> userIds) {
		Map<String, List<UserPostSummary>> map = new HashMap<>();
		if (userIds.isEmpty()) {
			return map;
		}
		var rows = dsl.select(USER_POSTS.USER_ID, POSTS.ID, POSTS.NAME, POSTS.CATEGORY, USER_POSTS.IS_MAIN)
				.from(USER_POSTS)
				.join(POSTS).on(USER_POSTS.POST_ID.eq(POSTS.ID).and(POSTS.DELETED_AT.isNull()))
				.where(USER_POSTS.USER_ID.in(userIds))
				.orderBy(USER_POSTS.IS_MAIN.desc(), POSTS.NAME.asc())
				.fetch();
		for (var row : rows) {
			UserPostSummary summary = new UserPostSummary();
			summary.setId(row.value2());
			summary.setName(row.value3());
			summary.setCategory(cc.betteradmin.model.UserPostSummary.CategoryEnum.fromValue(row.value4()));
			summary.setIsMain(row.value5());
			map.computeIfAbsent(row.value1(), k -> new ArrayList<>()).add(summary);
		}
		return map;
	}

	/** 批量查询 userIds 的所属组织名称（users.dept_id → depts 未删除）。 */
	private Map<String, String> loadDeptNames(List<String> userIds) {
		Map<String, String> map = new HashMap<>();
		if (userIds.isEmpty()) {
			return map;
		}
		var rows = dsl.select(USERS.ID, DEPTS.NAME)
				.from(USERS)
				.leftJoin(DEPTS).on(USERS.DEPT_ID.eq(DEPTS.ID).and(DEPTS.DELETED_AT.isNull()))
				.where(USERS.ID.in(userIds))
				.fetch();
		for (var row : rows) {
			map.put(row.value1(), row.value2());
		}
		return map;
	}

	/* ------------------------------------------------------------------ */
	/* 保护与校验                                                          */
	/* ------------------------------------------------------------------ */

	/** v1.4.6 写操作保护：本人 400 / 内置 admin 403 / super_admin 绑定 403（超管间豁免）。 */
	private void assertTargetOperable(cc.betteradmin.jooq.tables.records.UsersRecord target, String operatorId) {
		if (operatorId != null && target.getId().equals(operatorId)) {
			throw new BusinessException(400, "SELF_OPERATION_FORBIDDEN", "不能操作当前登录用户");
		}
		if (ADMIN_USERNAME.equals(target.getUsername())) {
			throw new BusinessException(403, "ADMIN_USER_PROTECTED", "系统内置管理员账号不可操作");
		}
		if (!filterSuperAdminIds(List.of(target.getId())).isEmpty()) {
			boolean operatorBound = operatorId != null && !filterSuperAdminIds(List.of(operatorId)).isEmpty();
			if (!operatorBound) {
				throw new BusinessException(403, "SUPER_ADMIN_USER_PROTECTED", "该用户绑定了超级管理员角色，不可操作");
			}
		}
	}

	/** 批量版保护校验：任一目标命中规则即整体拒绝（全有全无）。 */
	private void assertBatchOperable(List<cc.betteradmin.jooq.tables.records.UsersRecord> targets, String operatorId) {
		if (operatorId != null && targets.stream().anyMatch(t -> t.getId().equals(operatorId))) {
			throw new BusinessException(400, "SELF_OPERATION_FORBIDDEN", "不能操作当前登录用户");
		}
		if (targets.stream().anyMatch(t -> ADMIN_USERNAME.equals(t.getUsername()))) {
			throw new BusinessException(403, "ADMIN_USER_PROTECTED", "系统内置管理员账号不可操作");
		}
		Set<String> superAdminIds = filterSuperAdminIds(targets.stream().map(cc.betteradmin.jooq.tables.records.UsersRecord::getId).toList());
		if (!superAdminIds.isEmpty()) {
			boolean operatorBound = operatorId != null && !filterSuperAdminIds(List.of(operatorId)).isEmpty();
			if (!operatorBound) {
				throw new BusinessException(403, "SUPER_ADMIN_USER_PROTECTED", "该用户绑定了超级管理员角色，不可操作");
			}
		}
	}

	/** 查询 userIds 中绑定了 super_admin 角色的用户 id 集合。 */
	private Set<String> filterSuperAdminIds(List<String> userIds) {
		return filterSuperAdminIds(dsl, userIds);
	}

	private Set<String> filterSuperAdminIds(DSLContext ctx, List<String> userIds) {
		if (userIds.isEmpty()) {
			return Set.of();
		}
		return new HashSet<>(ctx.select(USER_ROLES.USER_ID)
				.from(USER_ROLES)
				.join(ROLES).on(USER_ROLES.ROLE_ID.eq(ROLES.ID))
				.where(USER_ROLES.USER_ID.in(userIds).and(ROLES.CODE.eq(Permissions.SUPER_ADMIN_ROLE_CODE)))
				.fetch(USER_ROLES.USER_ID));
	}

	private boolean roleContainsSuperAdmin(DSLContext ctx, List<String> roleIds) {
		if (roleIds == null || roleIds.isEmpty()) {
			return false;
		}
		return ctx.fetchExists(ctx.selectFrom(ROLES)
				.where(ROLES.ID.in(roleIds).and(ROLES.CODE.eq(Permissions.SUPER_ADMIN_ROLE_CODE))));
	}

	/** super_admin 绑定保护：移除 / 添加绑定均要求操作者自身为超管。 */
	private void assertValidRoleBindingChange(DSLContext ctx, String targetUserId,
			boolean operatorIsSuperAdmin, boolean hasSuperAdminInNew) {
		boolean hasSuperAdminInExisting = !filterSuperAdminIds(ctx, List.of(targetUserId)).isEmpty();
		if ((hasSuperAdminInExisting && !hasSuperAdminInNew)
				|| (!hasSuperAdminInExisting && hasSuperAdminInNew)) {
			if (!operatorIsSuperAdmin) {
				throw roleAssignmentForbidden("不能分配超级管理员角色或变更超级管理员用户的角色");
			}
		}
	}

	/**
	 * 角色分配授权边界（create / update 共用）：
	 * 非超管不能变更自己的角色集合，不能分配 super_admin，且目标角色权限位必须是操作者
	 * 当前有效权限的子集。角色行加锁后再读取 role_menus，避免与角色授权更新并发漂移；
	 * update 调用前先锁目标 users 行，保证自改角色集合检查基于最新绑定。
	 */
	private void assertRoleAssignmentAllowed(DSLContext ctx, String targetUserId, List<String> roleIds,
			AuthUser operator) {
		String operatorId = operator == null ? null : operator.getId();
		boolean operatorIsSuperAdmin = operator != null && operator.getRoles() != null
				&& operator.getRoles().contains(Permissions.SUPER_ADMIN_ROLE_CODE);
		Set<String> requestedRoleIds = roleIds == null ? Set.of() : new HashSet<>(roleIds);
		if (!operatorIsSuperAdmin && targetUserId != null && targetUserId.equals(operatorId)) {
			Set<String> existingRoleIds = new HashSet<>(ctx.select(USER_ROLES.ROLE_ID)
					.from(USER_ROLES)
					.where(USER_ROLES.USER_ID.eq(targetUserId))
					.fetch(USER_ROLES.ROLE_ID));
			if (!existingRoleIds.equals(requestedRoleIds)) {
				throw roleAssignmentForbidden("不能修改自己的角色");
			}
		}
		if (roleIds == null || roleIds.isEmpty()) {
			assertValidRoleBindingChange(ctx, targetUserId, operatorIsSuperAdmin, false);
			return;
		}

		var roleRows = ctx.select(ROLES.ID, ROLES.CODE)
				.from(ROLES)
				.where(ROLES.ID.in(roleIds).and(ROLES.ENABLED.eq(true)))
				.forUpdate()
				.fetch();
		Set<String> validIds = new HashSet<>();
		for (var row : roleRows) {
			validIds.add(row.value1());
		}
		List<String> invalid = roleIds.stream().filter(id -> !validIds.contains(id)).toList();
		if (!invalid.isEmpty()) {
			throw new BusinessException(400, "VALIDATION_ERROR", "角色不存在或已停用: " + String.join(", ", invalid));
		}

		boolean hasSuperAdminInNew = roleRows.stream()
				.anyMatch(row -> Permissions.SUPER_ADMIN_ROLE_CODE.equals(row.value2()));
		if (!operatorIsSuperAdmin && hasSuperAdminInNew) {
			throw roleAssignmentForbidden("不可为用户添加超级管理员角色");
		}
		if (!operatorIsSuperAdmin) {
			long operatorBits = operatorPermissions(operator);
			long targetBits = 0L;
			for (Long bits : ctx.select(ROLE_MENUS.PERMISSIONS)
					.from(ROLE_MENUS)
					.where(ROLE_MENUS.ROLE_ID.in(roleIds))
					.fetch(ROLE_MENUS.PERMISSIONS)) {
				if (bits != null) {
					targetBits |= bits;
				}
			}
			if ((targetBits & ~operatorBits) != 0L) {
				throw roleAssignmentForbidden("不能授出操作者自身没有的权限");
			}
		}
		assertValidRoleBindingChange(ctx, targetUserId, operatorIsSuperAdmin, hasSuperAdminInNew);
	}

	private long operatorPermissions(AuthUser operator) {
		if (operator == null || operator.getPermissions() == null) {
			return 0L;
		}
		try {
			return Long.parseLong(operator.getPermissions());
		} catch (NumberFormatException ex) {
			throw roleAssignmentForbidden("操作者权限信息无效");
		}
	}

	private BusinessException roleAssignmentForbidden(String message) {
		return new BusinessException(403, "ROLE_ASSIGNMENT_FORBIDDEN", message);
	}

	/** 主岗必须在关联岗位列表中（主岗至多一条由 isMain 唯一标记保证）。 */
	private void assertValidMainPost(String mainPostId, List<String> postIds) {
		if (mainPostId != null && !mainPostId.isEmpty() && postIds != null && !postIds.contains(mainPostId)) {
			throw new BusinessException(400, "VALIDATION_ERROR", "主岗必须在关联岗位列表中");
		}
	}

	private BusinessException translateWrite(DataAccessException err) {
		BusinessException mapped = PgErrors.translateUserWrite(err);
		return mapped;
	}

	private void writeLog(String action, String operatorId, String detailJson) {
		try {
			logsWriter.recordOperationLog(action, operatorId, detailJson);
		} catch (Exception e) {
			log.error("[users] 写入日志失败", e);
		}
	}

	private String detailJson(Object detail) {
		try {
			return objectMapper.writeValueAsString(detail);
		} catch (Exception e) {
			return null;
		}
	}

	/* ------------------------------------------------------------------ */
	/* 查询                                                                */
	/* ------------------------------------------------------------------ */

	public record ListResult(List<User> data, int page, int pageSize, long total) {
	}

	/** users 列表排序白名单（列名 → jOOQ 字段），与 Nest 的 SORTABLE_COLUMNS 一致。 */
	private static org.jooq.Field<?> sortColumn(String sort, Users u) {
		return switch (sort) {
			case "id" -> u.ID;
			case "username" -> u.USERNAME;
			case "email" -> u.EMAIL;
			case "displayName" -> u.DISPLAY_NAME;
			case "employeeNo" -> u.EMPLOYEE_NO;
			case "entryDate" -> u.ENTRY_DATE;
			case "employmentStatus" -> u.EMPLOYMENT_STATUS;
			case "status" -> u.STATUS;
			case "updatedAt" -> u.UPDATED_AT;
			default -> u.CREATED_AT; // 非白名单静默回落默认列（契约 v1.14.10 说明）
		};
	}

	private void assertPageSize(Integer pageSize) {
		if (pageSize != null && pageSize != 10 && pageSize != 20 && pageSize != 30 && pageSize != 40 && pageSize != 50) {
			throw BusinessException.validation();
		}
	}

	public ListResult findAll(Integer page, Integer pageSize, String search, String status, String sort, String order) {
		int p = page == null || page < 1 ? 1 : page;
		int ps = pageSize == null ? 10 : pageSize;
		assertPageSize(pageSize);
		if (status != null && !"active".equals(status) && !"disabled".equals(status)) {
			throw BusinessException.validation();
		}
		var conditions = new ArrayList<org.jooq.Condition>();
		conditions.add(USERS.DELETED_AT.isNull());
		if (status != null && !status.isBlank()) {
			conditions.add(USERS.STATUS.eq(status));
		}
		String normalizedSearch = search == null ? null : search.trim();
		if (normalizedSearch != null && !normalizedSearch.isEmpty()) {
			String pattern = "%" + normalizedSearch + "%";
			conditions.add(DSL.condition("{0} ILIKE {1}", USERS.USERNAME, DSL.val(pattern))
					.or(DSL.condition("{0} ILIKE {1}", USERS.EMAIL, DSL.val(pattern)))
					.or(DSL.condition("{0} ILIKE {1}", USERS.DISPLAY_NAME, DSL.val(pattern))));
		}
		var where = DSL.and(conditions);

		long total = dsl.select(DSL.count()).from(USERS).where(where).fetchOne(0, long.class);

		String effectiveSort = sort == null || sort.isBlank() ? "createdAt" : sort;
		boolean asc = "asc".equals(order);
		List<OrderField<?>> orderBy = new ArrayList<>();
		orderBy.add(asc ? sortColumn(effectiveSort, USERS).asc() : sortColumn(effectiveSort, USERS).desc());
		// 次级 createdAt 降序 + id 兜底，主列即 createdAt 时不重复加
		if (!"createdAt".equals(effectiveSort)) {
			orderBy.add(USERS.CREATED_AT.desc());
		}
		orderBy.add(USERS.ID.desc());

		var rows = dsl.selectFrom(USERS)
				.where(where)
				.orderBy(orderBy)
				.limit(ps)
				.offset((long) (p - 1) * ps)
				.fetch();

		List<String> ids = rows.stream().map(cc.betteradmin.jooq.tables.records.UsersRecord::getId).toList();
		Map<String, List<UserRoleSummary>> rolesMap = loadRoles(ids);
		Map<String, List<UserPostSummary>> postsMap = loadPosts(ids);
		Map<String, String> deptMap = loadDeptNames(ids);

		List<User> data = rows.stream()
				.map(row -> toView(row, deptMap.get(row.getId()), postsMap.getOrDefault(row.getId(), List.of()),
						rolesMap.getOrDefault(row.getId(), List.of())))
				.toList();
		return new ListResult(data, p, ps, total);
	}

	public User findOne(String id) {
		var row = dsl.selectFrom(USERS)
				.where(USERS.ID.eq(id).and(USERS.DELETED_AT.isNull()))
				.fetchOne();
		if (row == null) {
			throw new BusinessException(404, "USER_NOT_FOUND", "用户不存在");
		}
		return assembleView(row);
	}

	/** 读路径组装（写操作统一走这里回读，避免 returning 整行泄漏内部列，GAP-REPORT §8.1）。 */
	private User assembleView(cc.betteradmin.jooq.tables.records.UsersRecord row) {
		List<String> ids = List.of(row.getId());
		List<UserRoleSummary> roles = loadRoles(ids).getOrDefault(row.getId(), List.of());
		List<UserPostSummary> posts = loadPosts(ids).getOrDefault(row.getId(), List.of());
		String deptName = loadDeptNames(ids).get(row.getId());
		return toView(row, deptName, posts, roles);
	}

	private cc.betteradmin.jooq.tables.records.UsersRecord findActive(String id) {
		var row = dsl.selectFrom(USERS)
				.where(USERS.ID.eq(id).and(USERS.DELETED_AT.isNull()))
				.fetchOne();
		if (row == null) {
			throw new BusinessException(404, "USER_NOT_FOUND", "用户不存在");
		}
		return row;
	}

	/* ------------------------------------------------------------------ */
	/* 写操作                                                              */
	/* ------------------------------------------------------------------ */

	@Transactional
	public User create(cc.betteradmin.model.UserCreateRequest dto, AuthUser operator) {
		String operatorId = operator == null ? null : operator.getId();
		JsonNode body = RequestBodies.currentJson();
		RequestBodies.validateNullableEnumField(body, "gender", Set.of("male", "female"));
		RequestBodies.validateNullableEnumField(body, "employmentStatus", Set.of("employed", "resigned"));
		// Nest DTO 的 @Transform(trimTransform) 在校验前 trim：用户名 / 显示名 trim 后入库并校验 1..50
		String username = dto.getUsername() == null ? null : dto.getUsername().trim();
		if (username == null || username.isEmpty() || username.length() > 50) {
			throw BusinessException.validation();
		}
		String displayName = dto.getDisplayName() == null ? null : dto.getDisplayName().trim();
		if (displayName == null || displayName.isEmpty() || displayName.length() > 50) {
			throw BusinessException.validation();
		}
		Emails.assertValid(dto.getEmail());
		PasswordPolicy.assertFormatValid(dto.getPassword());
		PasswordPolicy.assertNotContainingUsername(dto.getPassword(), username);

		List<String> roleIds = dto.getRoleIds() == null ? List.of() : dto.getRoleIds();
		if (dto.getDeptId() != null && !dto.getDeptId().isEmpty()) {
			orgViews.assertValidDeptId(dto.getDeptId());
		}
		List<String> postIds = dto.getPostIds() == null ? List.of() : dto.getPostIds();
		orgViews.assertValidPostIds(postIds);
		assertValidMainPost(dto.getMainPostId(), postIds);

		String passwordHash = encoder.encode(dto.getPassword());
		String createdId;
		try {
			createdId = dsl.transactionResult(config -> {
				var ctx = config.dsl();
				String id = Ids.nextId();
				assertRoleAssignmentAllowed(ctx, id, roleIds, operator);
				ctx.insertInto(USERS)
						.set(USERS.ID, id)
						.set(USERS.USERNAME, username)
						.set(USERS.EMAIL, dto.getEmail())
						.set(USERS.PASSWORD_HASH, passwordHash)
						.set(USERS.DISPLAY_NAME, displayName)
						.set(USERS.AVATAR, dto.getAvatar())
						.set(USERS.STATUS, dto.getStatus() == null ? "active" : dto.getStatus().getValue())
						.set(USERS.DEPT_ID, dto.getDeptId())
						.set(USERS.EMPLOYEE_NO, dto.getEmployeeNo())
						.set(USERS.ENTRY_DATE, dto.getEntryDate())
						.set(USERS.EMPLOYMENT_STATUS, dto.getEmploymentStatus() == null ? null : dto.getEmploymentStatus().getValue())
						.set(USERS.GENDER, dto.getGender() == null ? null : dto.getGender().getValue())
						.set(USERS.CREATED_AT, OffsetDateTime.now())
						.set(USERS.UPDATED_AT, OffsetDateTime.now())
						.execute();
				if (!roleIds.isEmpty()) {
					for (String roleId : roleIds) {
						ctx.insertInto(USER_ROLES)
								.set(USER_ROLES.USER_ID, id)
								.set(USER_ROLES.ROLE_ID, roleId)
								.set(USER_ROLES.CREATED_AT, OffsetDateTime.now())
								.execute();
					}
				}
				if (!postIds.isEmpty()) {
					for (String postId : postIds) {
						ctx.insertInto(USER_POSTS)
								.set(USER_POSTS.USER_ID, id)
								.set(USER_POSTS.POST_ID, postId)
								.set(USER_POSTS.IS_MAIN, postId.equals(dto.getMainPostId()))
								.set(USER_POSTS.CREATED_AT, OffsetDateTime.now())
								.execute();
					}
				}
				return id;
			});
		} catch (DataAccessException err) {
			BusinessException mapped = translateWrite(err);
			if (mapped != null) {
				throw mapped;
			}
			throw err;
		}
		writeLog("user.create", operatorId, detailJson(Map.of(
				"id", createdId,
				"username", username,
				"roleIds", roleIds,
				"deptId", dto.getDeptId() == null ? "" : dto.getDeptId(),
				"postIds", postIds)));
		return findOne(createdId);
	}

	@Transactional
	public User update(String id, cc.betteradmin.model.UserUpdateRequest dto, AuthUser operator) {
		String operatorId = operator == null ? null : operator.getId();
		var existing = findActive(id);
		JsonNode body = RequestBodies.currentJson();
		RequestBodies.validateNullableEnumField(body, "gender", Set.of("male", "female"));
		RequestBodies.validateNullableEnumField(body, "employmentStatus", Set.of("employed", "resigned"));
		if (dto.getEmail() != null) {
			Emails.assertValid(dto.getEmail());
		}
		String displayName = dto.getDisplayName();
		if (displayName != null) {
			displayName = displayName.trim();
			if (displayName.isEmpty() || displayName.length() > 50) {
				throw BusinessException.validation();
			}
		}
		String effectiveDisplayName = displayName != null ? displayName : existing.getDisplayName();
		boolean hasAvatar = RequestBodies.has(body, "avatar");
		boolean hasDeptId = RequestBodies.has(body, "deptId");
		boolean hasEmployeeNo = RequestBodies.has(body, "employeeNo");
		boolean hasEntryDate = RequestBodies.has(body, "entryDate");
		boolean hasEmploymentStatus = RequestBodies.has(body, "employmentStatus");
		boolean hasGender = RequestBodies.has(body, "gender");
		// v1.4.6：编辑接口请求停用受保护用户时与 /status 端点同权拦截（资料编辑不受限）
		if (dto.getStatus() != null && "disabled".equals(dto.getStatus().getValue())) {
			assertTargetOperable(existing, operatorId);
		}
		if (dto.getDeptId() != null && !dto.getDeptId().isEmpty()) {
			orgViews.assertValidDeptId(dto.getDeptId());
		}
		if (dto.getPostIds() != null) {
			orgViews.assertValidPostIds(dto.getPostIds());
			assertValidMainPost(dto.getMainPostId(), dto.getPostIds());
		}

		String effectiveAvatar = hasAvatar ? dto.getAvatar() : existing.getAvatar();
		String effectiveDeptId = hasDeptId ? dto.getDeptId() : existing.getDeptId();
		String effectiveEmployeeNo = hasEmployeeNo ? dto.getEmployeeNo() : existing.getEmployeeNo();
		java.time.LocalDate effectiveEntryDate = hasEntryDate ? dto.getEntryDate() : existing.getEntryDate();
		String effectiveEmploymentStatus = hasEmploymentStatus
				? (dto.getEmploymentStatus() == null ? null : dto.getEmploymentStatus().getValue())
				: existing.getEmploymentStatus();
		String effectiveGender = hasGender
				? (dto.getGender() == null ? null : dto.getGender().getValue())
				: existing.getGender();

		try {
			dsl.transactionResult(config -> {
				var ctx = config.dsl();
				if (dto.getRoleIds() != null) {
					// 同一用户的角色绑定写入先串行化，再读取最新绑定做授权校验。
					ctx.selectFrom(USERS).where(USERS.ID.eq(id)).forUpdate().fetchOne();
					assertRoleAssignmentAllowed(ctx, id, dto.getRoleIds(), operator);
				}
				// v1.9.0 super_admin 绑定不变量：移除绑定前锁 super_admin 角色行，
				// 校验除目标外仍有启用中的超管绑定（停用用户不计入）
				if (dto.getRoleIds() != null && !roleContainsSuperAdmin(ctx, dto.getRoleIds())) {
					boolean bound = dsl.fetchExists(dsl.selectOne()
							.from(USER_ROLES)
							.join(ROLES).on(USER_ROLES.ROLE_ID.eq(ROLES.ID))
							.where(USER_ROLES.USER_ID.eq(id).and(ROLES.CODE.eq(Permissions.SUPER_ADMIN_ROLE_CODE))));
					if (bound) {
						ctx.selectFrom(ROLES)
								.where(ROLES.CODE.eq(Permissions.SUPER_ADMIN_ROLE_CODE))
								.forUpdate()
								.fetch();
						int activeOthers = ctx.select(DSL.count())
								.from(USER_ROLES)
								.join(ROLES).on(USER_ROLES.ROLE_ID.eq(ROLES.ID))
								.join(USERS).on(USER_ROLES.USER_ID.eq(USERS.ID))
								.where(ROLES.CODE.eq(Permissions.SUPER_ADMIN_ROLE_CODE)
										.and(USERS.STATUS.eq("active"))
										.and(USERS.DELETED_AT.isNull())
										.and(USER_ROLES.USER_ID.ne(id)))
								.fetchOne(0, int.class);
						if (activeOthers == 0) {
							throw new BusinessException(403, "SUPER_ADMIN_LAST_PROTECTED", "系统至少保留一个启用中的超级管理员绑定");
						}
					}
				}

				ctx.update(USERS)
						.set(USERS.EMAIL, dto.getEmail() != null ? dto.getEmail() : existing.getEmail())
						.set(USERS.DISPLAY_NAME, effectiveDisplayName)
						.set(USERS.AVATAR, effectiveAvatar)
						.set(USERS.STATUS, dto.getStatus() != null ? dto.getStatus().getValue() : existing.getStatus())
						.set(USERS.DEPT_ID, effectiveDeptId)
						.set(USERS.EMPLOYEE_NO, effectiveEmployeeNo)
						.set(USERS.ENTRY_DATE, effectiveEntryDate)
						.set(USERS.EMPLOYMENT_STATUS, effectiveEmploymentStatus)
						.set(USERS.GENDER, effectiveGender)
						.set(USERS.UPDATED_AT, OffsetDateTime.now())
						.where(USERS.ID.eq(id))
						.execute();

				if (dto.getRoleIds() != null) {
					ctx.deleteFrom(USER_ROLES).where(USER_ROLES.USER_ID.eq(id)).execute();
					for (String roleId : dto.getRoleIds()) {
						ctx.insertInto(USER_ROLES)
								.set(USER_ROLES.USER_ID, id)
								.set(USER_ROLES.ROLE_ID, roleId)
								.set(USER_ROLES.CREATED_AT, OffsetDateTime.now())
								.execute();
					}
				}
				if (dto.getPostIds() != null) {
					ctx.deleteFrom(USER_POSTS).where(USER_POSTS.USER_ID.eq(id)).execute();
					for (String postId : dto.getPostIds()) {
						ctx.insertInto(USER_POSTS)
								.set(USER_POSTS.USER_ID, id)
								.set(USER_POSTS.POST_ID, postId)
								.set(USER_POSTS.IS_MAIN, postId.equals(dto.getMainPostId()))
								.set(USER_POSTS.CREATED_AT, OffsetDateTime.now())
								.execute();
					}
				}
				return null;
			});
		} catch (DataAccessException err) {
			BusinessException mapped = translateWrite(err);
			if (mapped != null) {
				throw mapped;
			}
			throw err;
		}
		writeLog("user.update", operatorId, detailJson(Map.of(
				"id", id,
				"roleIds", dto.getRoleIds() == null ? List.of() : dto.getRoleIds(),
				"deptId", dto.getDeptId() == null ? "" : dto.getDeptId(),
				"postIds", dto.getPostIds() == null ? List.of() : dto.getPostIds())));
		return findOne(id);
	}

	/** 软删除同时清理角色 / 岗位绑定与托管会话。 */
	@Transactional
	public Void remove(String id, String operatorId) {
		var existing = findActive(id);
		assertTargetOperable(existing, operatorId);
		dsl.transactionResult(config -> {
			var ctx = config.dsl();
			OffsetDateTime now = OffsetDateTime.now();
			ctx.update(USERS).set(USERS.DELETED_AT, now).set(USERS.UPDATED_AT, now).where(USERS.ID.eq(id)).execute();
			ctx.deleteFrom(USER_ROLES).where(USER_ROLES.USER_ID.eq(id)).execute();
			ctx.deleteFrom(USER_POSTS).where(USER_POSTS.USER_ID.eq(id)).execute();
			ctx.deleteFrom(REFRESH_TOKENS).where(REFRESH_TOKENS.USER_ID.eq(id)).execute();
			return null;
		});
		writeLog("user.delete", operatorId, detailJson(Map.of("id", id)));
		return null;
	}

	/** 批量软删；部分 ID 无效或已删除时整体拒绝（400 INVALID_OPERATION）。 */
	@Transactional
	public Void batchRemove(List<String> ids, String operatorId) {
		if (ids.isEmpty()) {
			throw new BusinessException(400, "INVALID_OPERATION", "未提供有效的用户 ID");
		}
		var existing = dsl.selectFrom(USERS)
				.where(USERS.DELETED_AT.isNull().and(USERS.ID.in(ids)))
				.fetch();
		Set<String> validIds = new HashSet<>();
		for (var row : existing) {
			validIds.add(row.getId());
		}
		List<String> invalid = ids.stream().filter(id -> !validIds.contains(id)).toList();
		if (!invalid.isEmpty()) {
			throw new BusinessException(400, "INVALID_OPERATION", "部分用户 ID 无效或无权限操作");
		}
		assertBatchOperable(existing, operatorId);
		dsl.transactionResult(config -> {
			var ctx = config.dsl();
			OffsetDateTime now = OffsetDateTime.now();
			ctx.update(USERS).set(USERS.DELETED_AT, now).set(USERS.UPDATED_AT, now)
					.where(USERS.DELETED_AT.isNull().and(USERS.ID.in(ids)))
					.execute();
			ctx.deleteFrom(USER_ROLES).where(USER_ROLES.USER_ID.in(ids)).execute();
			ctx.deleteFrom(USER_POSTS).where(USER_POSTS.USER_ID.in(ids)).execute();
			ctx.deleteFrom(REFRESH_TOKENS).where(REFRESH_TOKENS.USER_ID.in(ids)).execute();
			return null;
		});
		writeLog("user.batch_delete", operatorId, detailJson(Map.of("ids", ids)));
		return null;
	}

	/** 重置密码：保护校验 → 跨字段密码策略 → bump tokenVersion + 清托管会话（强制重登）。 */
	@Transactional
	public Void resetPassword(String id, String newPassword, String operatorId) {
		var existing = findActive(id);
		assertTargetOperable(existing, operatorId);
		PasswordPolicy.assertFormatValid(newPassword);
		PasswordPolicy.assertNotContainingUsername(newPassword, existing.getUsername());
		PasswordPolicy.assertNotSameAsCurrent(newPassword, existing.getPasswordHash(), encoder);
		String passwordHash = encoder.encode(newPassword);
		dsl.transactionResult(config -> {
			var ctx = config.dsl();
			ctx.update(USERS)
					.set(USERS.PASSWORD_HASH, passwordHash)
					.set(USERS.TOKEN_VERSION, USERS.TOKEN_VERSION.plus(1))
					.set(USERS.UPDATED_AT, OffsetDateTime.now())
					.where(USERS.ID.eq(id))
					.execute();
			ctx.deleteFrom(REFRESH_TOKENS).where(REFRESH_TOKENS.USER_ID.eq(id)).execute();
			return null;
		});
		writeLog("user.reset_password", operatorId, detailJson(Map.of("id", id)));
		return null;
	}

	/**
	 * 停用 / 启用：停用 bump tokenVersion 并清空托管会话（即刻全端下线）；
	 * 解封不 bump。启用自己允许（保护仅在 disabled 时校验）。
	 */
	@Transactional
	public User updateStatus(String id, String status, String operatorId) {
		var existing = findActive(id);
		if ("disabled".equals(status)) {
			assertTargetOperable(existing, operatorId);
		}
		dsl.transactionResult(config -> {
			var ctx = config.dsl();
			var update = ctx.update(USERS)
					.set(USERS.STATUS, status)
					.set(USERS.UPDATED_AT, OffsetDateTime.now());
			if ("disabled".equals(status)) {
				update.set(USERS.TOKEN_VERSION, USERS.TOKEN_VERSION.plus(1));
			}
			update.where(USERS.ID.eq(id)).execute();
			if ("disabled".equals(status)) {
				ctx.deleteFrom(REFRESH_TOKENS).where(REFRESH_TOKENS.USER_ID.eq(id)).execute();
			}
			return null;
		});
		writeLog("user.status_update", operatorId, detailJson(Map.of("id", id, "status", status)));
		return findOne(id);
	}
}
