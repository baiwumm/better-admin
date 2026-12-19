package cc.betteradmin.roles;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.Map;

import org.jooq.DSLContext;
import org.springframework.dao.DataAccessException;
import org.jooq.impl.DSL;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import cc.betteradmin.common.BusinessException;
import cc.betteradmin.common.Ids;
import cc.betteradmin.common.PgErrors;
import cc.betteradmin.common.Permissions;
import cc.betteradmin.common.RequestBodies;
import cc.betteradmin.common.org.OrgViews;
import cc.betteradmin.jooq.tables.Menus;
import cc.betteradmin.jooq.tables.RoleMenus;
import cc.betteradmin.jooq.tables.Roles;
import cc.betteradmin.jooq.tables.UserRoles;
import cc.betteradmin.jooq.tables.Users;
import cc.betteradmin.logs.LogsWriter;
import cc.betteradmin.model.AuthUser;
import cc.betteradmin.model.Role;
import cc.betteradmin.model.RoleReader;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 角色领域服务——与 Nest 的 modules/roles/roles.service.ts 同逻辑：
 * super_admin 内置角色保护（改授权 / 停用 / 删除一律 403）、删除前行锁 + 在用 409、
 * 菜单授权全量替换（位掩码校验 + 菜单存在校验 + 行锁串行化并发保存）、
 * 关联用户摘要整页批量回填（userCount + 最近 3 人窗口）。
 */
@Service
public class RolesService {

	private static final Logger log = LoggerFactory.getLogger(RolesService.class);
	private static final Roles ROLES = Roles.ROLES;
	private static final RoleMenus ROLE_MENUS = RoleMenus.ROLE_MENUS;
	private static final UserRoles USER_ROLES = UserRoles.USER_ROLES;
	private static final Users USERS = Users.USERS;
	private static final Menus MENUS = Menus.MENUS;

	private final DSLContext dsl;
	private final OrgViews orgViews;
	private final LogsWriter logsWriter;
	private final ObjectMapper objectMapper = new ObjectMapper();

	public RolesService(DSLContext dsl, OrgViews orgViews, LogsWriter logsWriter) {
		this.dsl = dsl;
		this.orgViews = orgViews;
		this.logsWriter = logsWriter;
	}

	private Role toView(cc.betteradmin.jooq.tables.records.RolesRecord row) {
		Role view = new Role();
		view.setId(row.getId());
		view.setName(row.getName());
		view.setCode(row.getCode());
		view.setDescription(row.getDescription());
		view.setEnabled(row.getEnabled());
		view.setSort(row.getSort());
		view.setCreatedAt(row.getCreatedAt());
		view.setUpdatedAt(row.getUpdatedAt());
		// userCount / readers 是「管理列表接口回填」的可选键，Nest 详情不带；
		// 这里保持 null，由 OptionalViewJsonConfig 在序列化时省略（列表 findAll 覆盖真实值）。
		view.setUserCount(null);
		view.setReaders(null);
		return view;
	}

	private void assertNotSuperAdmin(cc.betteradmin.jooq.tables.records.RolesRecord role) {
		if (Permissions.SUPER_ADMIN_ROLE_CODE.equals(role.getCode())) {
			throw new BusinessException(403, "SUPER_ADMIN_ROLE_PROTECTED", "超级管理员为系统内置角色，不可修改或删除");
		}
	}

	private void writeLog(String action, String operatorId, String detailJson) {
		try {
			logsWriter.recordOperationLog(action, operatorId, detailJson);
		} catch (Exception e) {
			log.error("[roles] 写入日志失败", e);
		}
	}

	/* ------------------------------------------------------------------ */
	/* 查询                                                                */
	/* ------------------------------------------------------------------ */

	public record ListResult(List<Role> data, int page, int pageSize, long total) {
	}

	public ListResult findAll(Integer page, Integer pageSize, String search, String enabled) {
		int p = page == null || page < 1 ? 1 : page;
		int ps = pageSize == null ? 10 : pageSize;
		assertPageSize(pageSize);
		List<org.jooq.Condition> conditions = new ArrayList<>();
		String normalizedSearch = search == null ? null : search.trim();
		if (normalizedSearch != null && !normalizedSearch.isEmpty()) {
			String pattern = "%" + normalizedSearch + "%";
			conditions.add(DSL.condition("{0} ILIKE {1}", ROLES.NAME, DSL.val(pattern)).or(DSL.condition("{0} ILIKE {1}", ROLES.CODE, DSL.val(pattern))));
		}
		if (enabled != null && !enabled.isBlank()) {
			if (!"true".equals(enabled) && !"false".equals(enabled)) {
				throw BusinessException.validation();
			}
			conditions.add(ROLES.ENABLED.eq("true".equals(enabled)));
		}
		org.jooq.Condition where = conditions.isEmpty() ? DSL.noCondition() : DSL.and(conditions);

		long total = dsl.select(DSL.count()).from(ROLES).where(where).fetchOne(0, long.class);

		var rows = dsl.selectFrom(ROLES)
				.where(where)
				// sort 权重语义大在前；createdAt/id 兜底保证同 sort 值新角色在前、分页稳定
				.orderBy(ROLES.SORT.desc(), ROLES.CREATED_AT.desc(), ROLES.ID.desc())
				.limit(ps)
				.offset((long) (p - 1) * ps)
				.fetch();

		List<Role> views = rows.stream().map(this::toView).toList();
		List<String> roleIds = views.stream().map(Role::getId).toList();
		Map<String, Long> counts = loadUserCountsBatch(roleIds);
		Map<String, List<RoleReader>> readers = loadReadersBatch(roleIds);
		for (Role view : views) {
			view.setUserCount(counts.getOrDefault(view.getId(), 0L).intValue());
			view.setReaders(readers.getOrDefault(view.getId(), List.of()));
		}
		return new ListResult(views, p, ps, total);
	}

	private void assertPageSize(Integer pageSize) {
		if (pageSize != null && pageSize != 10 && pageSize != 20 && pageSize != 30 && pageSize != 40 && pageSize != 50) {
			throw BusinessException.validation();
		}
	}

	/** 批量统计角色的关联用户总数（仅在职且未删除，口径同 employedUserFilter）。 */
	private Map<String, Long> loadUserCountsBatch(List<String> roleIds) {
		Map<String, Long> map = new HashMap<>();
		if (roleIds.isEmpty()) {
			return map;
		}
		var rows = dsl.select(USER_ROLES.ROLE_ID, DSL.count())
				.from(USER_ROLES)
				.join(USERS).on(USER_ROLES.USER_ID.eq(USERS.ID)
						.and(USERS.DELETED_AT.isNull()
								.and(USERS.EMPLOYMENT_STATUS.isNull().or(USERS.EMPLOYMENT_STATUS.ne("resigned")))))
				.where(USER_ROLES.ROLE_ID.in(roleIds))
				.groupBy(USER_ROLES.ROLE_ID)
				.fetch();
		for (var row : rows) {
			map.put(row.value1(), row.value2().longValue());
		}
		return map;
	}

	/** 批量装载各角色最近 3 个关联用户（窗口函数每组取 3 条，与 Nest 同 SQL 语义）。 */
	private Map<String, List<RoleReader>> loadReadersBatch(List<String> roleIds) {
		Map<String, List<RoleReader>> map = new HashMap<>();
		if (roleIds.isEmpty()) {
			return map;
		}
		for (String id : roleIds) {
			map.put(id, new ArrayList<>());
		}
		var rn = DSL.rowNumber().over(DSL.partitionBy(USER_ROLES.ROLE_ID)
				.orderBy(USER_ROLES.CREATED_AT.desc(), USER_ROLES.USER_ID));
		var inner = dsl.select(USER_ROLES.ROLE_ID, USERS.ID.as("user_id"), USERS.DISPLAY_NAME.as("display_name"),
				USERS.AVATAR.as("avatar"), rn.as("rn"))
				.from(USER_ROLES)
				.join(USERS).on(USERS.ID.eq(USER_ROLES.USER_ID))
				.where(USER_ROLES.ROLE_ID.in(roleIds)
						.and(USERS.DELETED_AT.isNull())
						.and(USERS.EMPLOYMENT_STATUS.isNull().or(USERS.EMPLOYMENT_STATUS.ne("resigned"))))
				.asTable("t");
		var rows = dsl.select(inner.field(USER_ROLES.ROLE_ID), inner.field("user_id", String.class),
				inner.field("display_name", String.class), inner.field("avatar", String.class), inner.field("rn", Integer.class))
				.from(inner)
				.where(inner.field("rn", Integer.class).le(3))
				.fetch();
		for (var row : rows) {
			RoleReader reader = new RoleReader();
			reader.setId(row.value2());
			reader.setName(row.value3());
			reader.setAvatar(row.value4());
			map.computeIfAbsent(row.value1(), k -> new ArrayList<>()).add(reader);
		}
		return map;
	}

	/** 角色关联用户名单（在职过滤 + DirectoryEntry 回填），契约 v1.13.0。 */
	public record UsersResult(List<cc.betteradmin.model.DirectoryEntry> data, int page, int pageSize, long total) {
	}

	public UsersResult findUsers(String id, Integer page, Integer pageSize) {
		int p = page == null || page < 1 ? 1 : page;
		int ps = pageSize == null ? 10 : pageSize;
		assertPageSize(pageSize);
		var role = dsl.selectFrom(ROLES).where(ROLES.ID.eq(id)).fetchOne();
		if (role == null) {
			throw new BusinessException(404, "ROLE_NOT_FOUND", "角色不存在");
		}
		org.jooq.Condition employed = USERS.DELETED_AT.isNull()
				.and(USERS.EMPLOYMENT_STATUS.isNull().or(USERS.EMPLOYMENT_STATUS.ne("resigned")));
		long total = dsl.select(DSL.count())
				.from(USER_ROLES)
				.join(USERS).on(USER_ROLES.USER_ID.eq(USERS.ID).and(employed))
				.where(USER_ROLES.ROLE_ID.eq(id))
				.fetchOne(0, long.class);

		var rows = dsl.select(USERS.ID, USERS.USERNAME, USERS.DISPLAY_NAME, USERS.AVATAR, USERS.EMPLOYEE_NO,
				USERS.DEPT_ID, USERS.PHONE, USERS.EMAIL, USERS.ENTRY_DATE, USERS.EMPLOYMENT_STATUS)
				.from(USER_ROLES)
				.join(USERS).on(USER_ROLES.USER_ID.eq(USERS.ID).and(employed))
				.where(USER_ROLES.ROLE_ID.eq(id))
				.orderBy(USERS.CREATED_AT.desc(), USERS.ID.desc())
				.limit(ps)
				.offset((long) (p - 1) * ps)
				.fetch();

		List<String> userIds = rows.stream().map(r -> r.value1()).toList();
		Map<String, OrgViews.DirectoryExtras> extrasMap = orgViews.loadDirectoryExtras(userIds);
		List<cc.betteradmin.model.DirectoryEntry> data = rows.stream().map(r -> {
			var extras = extrasMap.get(r.value1());
			cc.betteradmin.model.DirectoryEntry entry = new cc.betteradmin.model.DirectoryEntry();
			entry.setId(r.value1());
			entry.setUsername(r.value2());
			entry.setDisplayName(r.value3());
			entry.setAvatar(r.value4());
			entry.setEmployeeNo(r.value5());
			entry.setDeptId(extras == null ? null : extras.deptId());
			entry.setDeptPath(extras == null ? null : extras.deptPath());
			entry.setMainPostId(extras == null ? null : extras.mainPostId());
			entry.setMainPostName(extras == null ? null : extras.mainPostName());
			entry.setPhone(r.value7());
			entry.setEmail(r.value8());
			entry.setEntryDate(r.value9());
			entry.setEmploymentStatus(OrgViews.normalizeEmploymentStatus(r.value10())
					.equals("resigned") ? cc.betteradmin.model.DirectoryEntry.EmploymentStatusEnum.RESIGNED
							: cc.betteradmin.model.DirectoryEntry.EmploymentStatusEnum.EMPLOYED);
			return entry;
		}).toList();
		return new UsersResult(data, p, ps, total);
	}

	/* ------------------------------------------------------------------ */
	/* 写操作                                                              */
	/* ------------------------------------------------------------------ */

	public Role findOne(String id) {
		var row = dsl.selectFrom(ROLES).where(ROLES.ID.eq(id)).fetchOne();
		if (row == null) {
			throw new BusinessException(404, "ROLE_NOT_FOUND", "角色不存在");
		}
		return toView(row);
	}

	@Transactional
	public Role create(cc.betteradmin.model.RoleCreateRequest dto, String operatorId) {
		if (dto.getSort() != null && dto.getSort() < 0) {
			throw BusinessException.validation();
		}
		try {
			String id = Ids.nextId();
			var row = dsl.insertInto(ROLES)
					.set(ROLES.ID, id)
					.set(ROLES.NAME, dto.getName())
					.set(ROLES.CODE, dto.getCode())
					.set(ROLES.DESCRIPTION, dto.getDescription())
					.set(ROLES.ENABLED, dto.getEnabled() == null ? Boolean.TRUE : dto.getEnabled())
					.set(ROLES.SORT, dto.getSort() == null ? 0 : dto.getSort())
					.set(ROLES.CREATED_AT, OffsetDateTime.now())
					.set(ROLES.UPDATED_AT, OffsetDateTime.now())
					.returning()
					.fetchOne();
			writeLog("role.create", operatorId, toJson(Map.of("id", row.getId(), "code", row.getCode())));
			return toView(row);
		} catch (DataAccessException err) {
			BusinessException mapped = PgErrors.translateRoleWrite(err);
			if (mapped != null) {
				throw mapped;
			}
			throw err;
		}
	}

	private String toJson(Object detail) {
		try {
			return objectMapper.writeValueAsString(detail);
		} catch (Exception e) {
			return null;
		}
	}

	@Transactional
	public Role update(String id, cc.betteradmin.model.RoleUpdateRequest dto, String operatorId) {
		if (dto.getSort() != null && dto.getSort() < 0) {
			throw BusinessException.validation();
		}
		var existing = dsl.selectFrom(ROLES).where(ROLES.ID.eq(id)).fetchOne();
		if (existing == null) {
			throw new BusinessException(404, "ROLE_NOT_FOUND", "角色不存在");
		}
		// super_admin 不可停用（enabled 参与聚合，停用将使绑定用户全后台失权）；
		// name/description/sort 无权限语义，允许修改
		if (Permissions.SUPER_ADMIN_ROLE_CODE.equals(existing.getCode())
				&& Boolean.FALSE.equals(dto.getEnabled())) {
			throw new BusinessException(403, "SUPER_ADMIN_ROLE_PROTECTED", "超级管理员为系统内置角色，不可停用");
		}
		JsonNode body = RequestBodies.currentJson();
		String description = RequestBodies.has(body, "description")
				? dto.getDescription()
				: existing.getDescription();
		try {
			var row = dsl.update(ROLES)
					.set(ROLES.NAME, dto.getName() != null ? dto.getName() : existing.getName())
					// 未传保持原值；显式 null 清空（presence 判定，与 Nest 的 undefined 语义一致）
					.set(ROLES.DESCRIPTION, description)
					.set(ROLES.ENABLED, dto.getEnabled() != null ? dto.getEnabled() : existing.getEnabled())
					.set(ROLES.SORT, dto.getSort() != null ? dto.getSort() : existing.getSort())
					.set(ROLES.UPDATED_AT, OffsetDateTime.now())
					.where(ROLES.ID.eq(id))
					.returning()
					.fetchOne();
			writeLog("role.update", operatorId, toJson(Map.of("id", id)));
			return toView(row);
		} catch (DataAccessException err) {
			BusinessException mapped = PgErrors.translateRoleWrite(err);
			if (mapped != null) {
				throw mapped;
			}
			throw err;
		}
	}

	@Transactional
	public Void remove(String id, String operatorId) {
		dsl.transactionResult(config -> {
			var ctx = config.dsl();
			var existing = ctx.selectFrom(ROLES).where(ROLES.ID.eq(id)).forUpdate().fetchOne();
			if (existing == null) {
				throw new BusinessException(404, "ROLE_NOT_FOUND", "角色不存在");
			}
			assertNotSuperAdmin(existing);
			long cnt = ctx.select(DSL.count()).from(USER_ROLES).where(USER_ROLES.ROLE_ID.eq(id))
					.fetchOne(0, long.class);
			if (cnt > 0) {
				throw new BusinessException(409, "ROLE_IN_USE", "该角色已关联用户，无法删除");
			}
			ctx.deleteFrom(ROLES).where(ROLES.ID.eq(id)).execute();
			return null;
		});
		writeLog("role.delete", operatorId, toJson(Map.of("id", id)));
		return null;
	}

	/** GET /roles/:id/menus — 该角色当前菜单授权列表（位归一为正数字符串）。 */
	public cc.betteradmin.model.RoleMenusResponse getMenus(String id) {
		var existing = dsl.selectFrom(ROLES).where(ROLES.ID.eq(id)).fetchOne();
		if (existing == null) {
			throw new BusinessException(404, "ROLE_NOT_FOUND", "角色不存在");
		}
		var rows = dsl.select(ROLE_MENUS.MENU_ID, ROLE_MENUS.PERMISSIONS)
				.from(ROLE_MENUS)
				.where(ROLE_MENUS.ROLE_ID.eq(id))
				.fetch();
		cc.betteradmin.model.RoleMenusResponse response = new cc.betteradmin.model.RoleMenusResponse();
		response.setRoleId(id);
		List<cc.betteradmin.model.RoleMenuPermission> menus = new ArrayList<>();
		for (var row : rows) {
			menus.add(new cc.betteradmin.model.RoleMenuPermission()
					.menuId(row.value1())
					.permissions(Long.toString(Permissions.normalizeBits(row.value2()))));
		}
		response.setMenus(menus);
		return response;
	}

	/** PUT /roles/:id/menus — 全量替换授权（行锁串行化，校验先行）。 */
	@Transactional
	public cc.betteradmin.model.RoleMenusResponse updateMenus(String id,
			cc.betteradmin.model.RoleMenusUpdateRequest dto, String operatorId, AuthUser operator) {
		// DTO 层校验先于 404 / 超级管理员保护：permissions 必须是整数字符串（3.3(d)）
		if (dto.getMenus() != null) {
			for (var m : dto.getMenus()) {
				if (m == null || m.getPermissions() == null || !m.getPermissions().matches("^-?\\d+$")) {
					throw BusinessException.validation();
				}
			}
		}
		var existing = dsl.selectFrom(ROLES).where(ROLES.ID.eq(id)).fetchOne();
		if (existing == null) {
			throw new BusinessException(404, "ROLE_NOT_FOUND", "角色不存在");
		}
		assertNotSuperAdmin(existing);

		List<String> menuIds = dto.getMenus() == null ? List.of()
				: dto.getMenus().stream().map(cc.betteradmin.model.RoleMenuPermission::getMenuId).toList();
		if (!menuIds.isEmpty()) {
			Set<String> found = new java.util.HashSet<>(dsl.select(MENUS.ID).from(MENUS).where(MENUS.ID.in(menuIds)).fetch(MENUS.ID));
			List<String> invalid = menuIds.stream().filter(mid -> !found.contains(mid)).toList();
			if (!invalid.isEmpty()) {
				throw new BusinessException(400, "INVALID_OPERATION", "部分 menuId 不存在");
			}
		}
		// 菜单声明位：授权不得超出菜单自身声明的范围；同时不得授出操作者自身没有的位
		java.util.Map<String, Long> declaredBits = new java.util.HashMap<>();
		if (!menuIds.isEmpty()) {
			var menuRows = dsl.select(MENUS.ID, MENUS.PERMISSIONS)
					.from(MENUS)
					.where(MENUS.ID.in(menuIds))
					.fetch();
			for (var row : menuRows) {
				declaredBits.put(row.value1(), row.value2());
			}
		}

		long operatorBits = operator == null ? 0L : Long.parseLong(operator.getPermissions());
		boolean operatorIsSuperAdmin = operatorBits == Permissions.SUPER_ADMIN_BITS
				|| operatorBits == Permissions.SUPER_ADMIN_BITS_POSITIVE;
		if (dto.getMenus() != null) {
			for (var m : dto.getMenus()) {
				long bits = assertValidBits(m.getPermissions());
				long declared = declaredBits.getOrDefault(m.getMenuId(), 0L);

				if ((bits == Permissions.SUPER_ADMIN_BITS || bits == Permissions.SUPER_ADMIN_BITS_POSITIVE)
						&& !operatorIsSuperAdmin) {
					throw new BusinessException(400, "INVALID_OPERATION", "只有超级管理员可以使用全量权限位");
				}
				if ((bits & ~declared) != 0L) {
					throw new BusinessException(400, "INVALID_OPERATION", "授权位超出菜单声明范围");
				}
				if (!operatorIsSuperAdmin && (bits & ~operatorBits) != 0L) {
					throw new BusinessException(400, "INVALID_OPERATION", "不能授出操作者自身没有的权限");
				}
			}
		}

		dsl.transactionResult(config -> {
			var ctx = config.dsl();
			var locked = ctx.selectFrom(ROLES).where(ROLES.ID.eq(id)).forUpdate().fetch();
			if (locked.isEmpty()) {
				throw new BusinessException(404, "ROLE_NOT_FOUND", "角色不存在");
			}
			ctx.deleteFrom(ROLE_MENUS).where(ROLE_MENUS.ROLE_ID.eq(id)).execute();
			if (dto.getMenus() != null) {
				for (var m : dto.getMenus()) {
					ctx.insertInto(ROLE_MENUS)
							.set(ROLE_MENUS.ROLE_ID, id)
							.set(ROLE_MENUS.MENU_ID, m.getMenuId())
							.set(ROLE_MENUS.PERMISSIONS, Long.parseLong(m.getPermissions()))
							.set(ROLE_MENUS.CREATED_AT, OffsetDateTime.now())
							.execute();
				}
			}
			return null;
		});
		writeLog("role.menus_update", operatorId,
				toJson(Map.of("id", id, "count", dto.getMenus() == null ? 0 : dto.getMenus().size())));
		return getMenus(id);
	}

	/** 位掩码校验（permissions.enum.assertValidBits）：非法 → 400 INVALID_OPERATION。 */
	private long assertValidBits(String raw) {
		long bits;
		try {
			bits = Long.parseLong(raw);
		} catch (NumberFormatException e) {
			throw new BusinessException(400, "INVALID_OPERATION", "permissions 不是合法的位掩码");
		}
		if (bits == Permissions.SUPER_ADMIN_BITS || bits == Permissions.SUPER_ADMIN_BITS_POSITIVE) {
			return bits;
		}
		if (bits < 0 || (bits & ~Permissions.ALL_PERMISSION_BITS) != 0) {
			throw new BusinessException(400, "INVALID_OPERATION", "permissions 包含非法权限位");
		}
		return bits;
	}
}
