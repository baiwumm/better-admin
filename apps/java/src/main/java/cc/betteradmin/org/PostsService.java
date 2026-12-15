package cc.betteradmin.org;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.jooq.DSLContext;
import org.jooq.Field;
import org.jooq.impl.DSL;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import cc.betteradmin.common.BusinessException;
import cc.betteradmin.common.Ids;
import cc.betteradmin.common.PgErrors;
import cc.betteradmin.common.org.OrgViews;
import cc.betteradmin.jooq.tables.Posts;
import cc.betteradmin.jooq.tables.UserPosts;
import cc.betteradmin.jooq.tables.Users;
import cc.betteradmin.logs.LogsWriter;
import cc.betteradmin.model.DirectoryEntry;
import cc.betteradmin.model.Post;
import cc.betteradmin.model.PostCreateRequest;
import cc.betteradmin.model.PostUpdateRequest;
import tools.jackson.databind.ObjectMapper;

/**
 * 岗位领域服务——与 Nest 的 modules/org/posts.service.ts 同逻辑：
 * 列表 deptId 过滤走递归 CTE（含全部下级组织）、deptPath 全量内存拼链、
 * 在职人数（user_posts → users 未删且在职）批量回填防 N+1、
 * 删除前校验在职人数（409 message 携带人数）并事务内同步清理 user_posts。
 *
 * 契约语义口径：rank 为可空标量，null = 清空（Nest 以 undefined 区分「不修改」，
 * 差异说明同 DeptsService 类注释）。
 */
@Service
public class PostsService {

	private static final Logger log = LoggerFactory.getLogger(PostsService.class);
	private static final Posts POSTS = Posts.POSTS;
	private static final UserPosts USER_POSTS = UserPosts.USER_POSTS;
	private static final Users USERS = Users.USERS;

	private static final Set<String> SORTABLE_COLUMNS = Set.of("name", "category", "rank", "status", "createdAt", "updatedAt");

	private final DSLContext dsl;
	private final OrgViews orgViews;
	private final LogsWriter logsWriter;
	private final ObjectMapper objectMapper = new ObjectMapper();

	public PostsService(DSLContext dsl, OrgViews orgViews, LogsWriter logsWriter) {
		this.dsl = dsl;
		this.orgViews = orgViews;
		this.logsWriter = logsWriter;
	}

	private Post toView(cc.betteradmin.jooq.tables.records.PostsRecord row, String deptPath, int userCount) {
		Post view = new Post();
		view.setId(row.getId());
		view.setDeptId(row.getDeptId());
		view.setDeptPath(deptPath);
		view.setName(row.getName());
		view.setCategory(Post.CategoryEnum.fromValue(row.getCategory()));
		view.setRank(row.getRank());
		view.setStatus(Post.StatusEnum.fromValue(row.getStatus()));
		view.setUserCount(userCount);
		view.setCreatedAt(row.getCreatedAt());
		view.setUpdatedAt(row.getUpdatedAt());
		return view;
	}

	/** 批量统计岗位在职人数（user_posts → users 未删且在职），避免 N+1。 */
	private Map<String, Integer> loadUserCounts(List<String> postIds) {
		Map<String, Integer> map = new HashMap<>();
		if (postIds.isEmpty()) {
			return map;
		}
		var rows = dsl.select(USER_POSTS.POST_ID, DSL.count())
				.from(USER_POSTS)
				.join(USERS).on(USER_POSTS.USER_ID.eq(USERS.ID).and(OrgViews.employedUserFilter(USERS)))
				.where(USER_POSTS.POST_ID.in(postIds))
				.groupBy(USER_POSTS.POST_ID)
				.fetch();
		for (var r : rows) {
			map.put(r.value1(), r.value2().intValue());
		}
		return map;
	}

	public record PostsListResult(List<Post> data, int page, int pageSize, long total) {
	}

	public PostsListResult findAll(Integer page, Integer pageSize, String deptId, String keyword, String category,
			String status, String sort, String order) {
		int p = page == null || page < 1 ? 1 : page;
		assertPageSize(pageSize);
		int ps = pageSize == null ? 10 : pageSize;

		org.jooq.Condition where = POSTS.DELETED_AT.isNull();
		if (deptId != null) {
			// 含所选组织的全部下级组织（递归 CTE）
			where = where.and(POSTS.DEPT_ID.in(orgViews.collectDeptSubtreeIds(deptId)));
		}
		String normalizedKeyword = keyword == null ? null : keyword.trim();
		if (normalizedKeyword != null && !normalizedKeyword.isEmpty()) {
			where = where.and(DSL.condition("{0} ILIKE {1}", POSTS.NAME, DSL.val("%" + normalizedKeyword + "%")));
		}
		if (category != null) {
			where = where.and(POSTS.CATEGORY.eq(category));
		}
		if (status != null) {
			where = where.and(POSTS.STATUS.eq(status));
		}

		long total = dsl.select(DSL.count())
				.from(POSTS)
				.where(where)
				.fetchOne(0, long.class);

		// 排序白名单避免注入；默认创建时间降序；
		// 次级 createdAt 降序 + id 兜底，主列即 createdAt 时不重复加
		String sortCol = sort != null && SORTABLE_COLUMNS.contains(sort) ? sort : "createdAt";
		boolean asc = "asc".equals(order);
		Field<?> primary = switch (sortCol) {
			case "name" -> POSTS.NAME;
			case "category" -> POSTS.CATEGORY;
			case "rank" -> POSTS.RANK;
			case "status" -> POSTS.STATUS;
			case "createdAt" -> POSTS.CREATED_AT;
			default -> POSTS.UPDATED_AT;
		};
		List<org.jooq.OrderField<?>> orderBy = new ArrayList<>();
		orderBy.add(asc ? primary.asc() : primary.desc());
		if (!"createdAt".equals(sortCol)) {
			orderBy.add(POSTS.CREATED_AT.desc());
		}
		orderBy.add(POSTS.ID.desc());

		var rows = dsl.selectFrom(POSTS)
				.where(where)
				.orderBy(orderBy)
				.limit(ps)
				.offset((long) (p - 1) * ps)
				.fetch();

		Map<String, String> deptPathMap = orgViews.buildDeptPathMap();
		Map<String, Integer> userCountMap = loadUserCounts(rows.map(cc.betteradmin.jooq.tables.records.PostsRecord::getId));
		List<Post> data = rows.stream()
				.map(r -> toView(r, deptPathMap.getOrDefault(r.getDeptId(), ""), userCountMap.getOrDefault(r.getId(), 0)))
				.toList();
		return new PostsListResult(data, p, ps, total);
	}

	public Post findOne(String id) {
		var row = dsl.selectFrom(POSTS)
				.where(POSTS.ID.eq(id).and(POSTS.DELETED_AT.isNull()))
				.fetchOne();
		if (row == null) {
			throw new BusinessException(404, "POST_NOT_FOUND", "岗位不存在");
		}
		Map<String, String> deptPathMap = orgViews.buildDeptPathMap();
		int userCount = loadUserCounts(List.of(id)).getOrDefault(id, 0);
		return toView(row, deptPathMap.getOrDefault(row.getDeptId(), ""), userCount);
	}

	private static void assertName(String name) {
		if (name == null || name.isEmpty() || name.length() > 100) {
			throw BusinessException.validation();
		}
	}

	private static void assertPageSize(Integer pageSize) {
		if (pageSize != null && pageSize != 10 && pageSize != 20 && pageSize != 30 && pageSize != 40 && pageSize != 50) {
			throw BusinessException.validation();
		}
	}

	private BusinessException translateUnique(DataAccessException err) {
		return PgErrors.translatePostWrite(err);
	}

	@Transactional
	public Post create(PostCreateRequest dto, String operatorId) {
		assertName(dto.getName());
		orgViews.assertValidDeptId(dto.getDeptId());

		String id = Ids.nextId();
		try {
			dsl.insertInto(POSTS)
					.set(POSTS.ID, id)
					.set(POSTS.NAME, dto.getName())
					.set(POSTS.DEPT_ID, dto.getDeptId())
					.set(POSTS.CATEGORY, dto.getCategory().getValue())
					.set(POSTS.RANK, dto.getRank() == null ? "" : dto.getRank())
					.set(POSTS.STATUS, dto.getStatus() == null ? "enabled" : dto.getStatus().getValue())
					.set(POSTS.CREATED_AT, OffsetDateTime.now())
					.set(POSTS.UPDATED_AT, OffsetDateTime.now())
					.execute();
		} catch (DataAccessException err) {
			BusinessException mapped = translateUnique(err);
			if (mapped != null) {
				throw mapped;
			}
			throw err;
		}

		writeLog("post.create", operatorId, toJson(Map.of("id", id, "name", dto.getName(), "deptId", dto.getDeptId())));
		return findOne(id);
	}

	@Transactional
	public Post update(String id, PostUpdateRequest dto, String operatorId) {
		if (dto.getName() != null) {
			assertName(dto.getName());
		}
		var existing = dsl.selectFrom(POSTS)
				.where(POSTS.ID.eq(id).and(POSTS.DELETED_AT.isNull()))
				.fetchOne();
		if (existing == null) {
			throw new BusinessException(404, "POST_NOT_FOUND", "岗位不存在");
		}
		if (dto.getDeptId() != null && !dto.getDeptId().equals(existing.getDeptId())) {
			orgViews.assertValidDeptId(dto.getDeptId());
		}

		try {
			dsl.update(POSTS)
					.set(POSTS.NAME, dto.getName() == null ? existing.getName() : dto.getName())
					.set(POSTS.DEPT_ID, dto.getDeptId() == null ? existing.getDeptId() : dto.getDeptId())
					.set(POSTS.CATEGORY, dto.getCategory() == null ? existing.getCategory() : dto.getCategory().getValue())
					// rank 契约非 nullable（Nest DTO @IsString 拒显式 null）；生成模型无法区分
					// absent 与显式 null，统一按 absent 语义保持现值，避免写 NOT NULL 列报错
					.set(POSTS.RANK, dto.getRank() == null ? existing.getRank() : dto.getRank())
					.set(POSTS.STATUS, dto.getStatus() == null ? existing.getStatus() : dto.getStatus().getValue())
					.set(POSTS.UPDATED_AT, OffsetDateTime.now())
					.where(POSTS.ID.eq(id))
					.execute();
		} catch (DataAccessException err) {
			BusinessException mapped = translateUnique(err);
			if (mapped != null) {
				throw mapped;
			}
			throw err;
		}

		var after = dsl.select(POSTS.DEPT_ID, POSTS.STATUS).from(POSTS).where(POSTS.ID.eq(id)).fetchOne();
		writeLog("post.update", operatorId, toJson(Map.of("id", id, "deptId", after.value1(), "status", after.value2())));
		return findOne(id);
	}

	/**
	 * 删除岗位（软删）。校验在职人员：存在 → 409 POST_HAS_ACTIVE_USERS（message 携带人数）。
	 * 通过后事务内软删除并同步清理 user_post 关联（岗位软删不触发数据库级联）。
	 */
	@Transactional
	public void remove(String id, String operatorId) {
		var existing = dsl.selectFrom(POSTS)
				.where(POSTS.ID.eq(id).and(POSTS.DELETED_AT.isNull()))
				.fetchOne();
		if (existing == null) {
			throw new BusinessException(404, "POST_NOT_FOUND", "岗位不存在");
		}

		int userCount = loadUserCounts(List.of(id)).getOrDefault(id, 0);
		if (userCount > 0) {
			throw new BusinessException(409, "POST_HAS_ACTIVE_USERS",
					"该岗位下存在 " + userCount + " 名在职人员，请先调岗或离职处理");
		}

		OffsetDateTime now = OffsetDateTime.now();
		dsl.update(POSTS)
				.set(POSTS.DELETED_AT, now)
				.set(POSTS.UPDATED_AT, now)
				.where(POSTS.ID.eq(id))
				.execute();
		dsl.deleteFrom(USER_POSTS).where(USER_POSTS.POST_ID.eq(id)).execute();
		writeLog("post.delete", operatorId, toJson(Map.of("id", id, "name", existing.getName())));
	}

	/** 岗位在职人员名单（在职人数穿透）：仅在职且未删除的用户。 */
	public record MembersResult(List<DirectoryEntry> data, int page, int pageSize, long total) {
	}

	public MembersResult findMembers(String id, Integer page, Integer pageSize) {
		int p = page == null || page < 1 ? 1 : page;
		assertPageSize(pageSize);
		int ps = pageSize == null ? 10 : pageSize;

		var post = dsl.selectFrom(POSTS)
				.where(POSTS.ID.eq(id).and(POSTS.DELETED_AT.isNull()))
				.fetchOne();
		if (post == null) {
			throw new BusinessException(404, "POST_NOT_FOUND", "岗位不存在");
		}

		org.jooq.Condition employed = OrgViews.employedUserFilter(USERS);
		long total = dsl.select(DSL.count())
				.from(USER_POSTS)
				.join(USERS).on(USER_POSTS.USER_ID.eq(USERS.ID).and(employed))
				.where(USER_POSTS.POST_ID.eq(id))
				.fetchOne(0, long.class);

		// 与全站列表口径一致：创建时间降序 + id 兜底保证分页稳定
		var rows = dsl.select(USERS.ID, USERS.USERNAME, USERS.DISPLAY_NAME, USERS.AVATAR, USERS.EMPLOYEE_NO,
				USERS.PHONE, USERS.EMAIL, USERS.ENTRY_DATE, USERS.EMPLOYMENT_STATUS)
				.from(USER_POSTS)
				.join(USERS).on(USER_POSTS.USER_ID.eq(USERS.ID).and(employed))
				.where(USER_POSTS.POST_ID.eq(id))
				.orderBy(USERS.CREATED_AT.desc(), USERS.ID.desc())
				.limit(ps)
				.offset((long) (p - 1) * ps)
				.fetch();

		Map<String, OrgViews.DirectoryExtras> extrasMap = orgViews.loadDirectoryExtras(rows.map(r -> r.value1()));
		List<DirectoryEntry> data = rows.stream().map(r -> {
			var extras = extrasMap.get(r.value1());
			DirectoryEntry entry = new DirectoryEntry();
			entry.setId(r.value1());
			entry.setUsername(r.value2());
			entry.setDisplayName(r.value3());
			entry.setAvatar(r.value4());
			entry.setEmployeeNo(r.value5());
			entry.setDeptId(extras == null ? null : extras.deptId());
			entry.setDeptPath(extras == null ? null : extras.deptPath());
			entry.setMainPostId(extras == null ? null : extras.mainPostId());
			entry.setMainPostName(extras == null ? null : extras.mainPostName());
			entry.setPhone(r.value6());
			entry.setEmail(r.value7());
			entry.setEntryDate(r.value8());
			entry.setEmploymentStatus(OrgViews.normalizeEmploymentStatus(r.value9()).equals("resigned")
					? DirectoryEntry.EmploymentStatusEnum.RESIGNED
					: DirectoryEntry.EmploymentStatusEnum.EMPLOYED);
			return entry;
		}).toList();
		return new MembersResult(data, p, ps, total);
	}

	private void writeLog(String action, String operatorId, String detailJson) {
		try {
			logsWriter.recordOperationLog(action, operatorId, detailJson);
		} catch (Exception err) {
			log.error("[posts] 写入日志失败:", err);
		}
	}

	private String toJson(Object detail) {
		try {
			return objectMapper.writeValueAsString(detail);
		} catch (Exception e) {
			return null;
		}
	}
}
