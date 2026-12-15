package cc.betteradmin.common.org;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.jooq.Condition;
import org.jooq.DSLContext;
import org.springframework.stereotype.Component;

import cc.betteradmin.common.BusinessException;
import cc.betteradmin.jooq.tables.Depts;
import cc.betteradmin.jooq.tables.Posts;
import cc.betteradmin.jooq.tables.UserPosts;
import cc.betteradmin.jooq.tables.Users;

/**
 * 组织与权限中心共享视图 helper——对应 Nest 的 modules/org/org-views.ts：
 * deptPath 组织完整路径（祖先链 name 以 / 连接，全量内存拼链）、在职过滤、
 * 部门 / 岗位关联校验、通讯录摘要批量装载。岗位成员穿透与通讯录共用。
 */
@Component
public class OrgViews {

	private static final Users USERS = Users.USERS;
	private static final Depts DEPTS = Depts.DEPTS;
	private static final UserPosts USER_POSTS = UserPosts.USER_POSTS;
	private static final Posts POSTS = Posts.POSTS;

	public record DirectoryExtras(String deptId, String deptPath, String mainPostId, String mainPostName) {
	}

	private final DSLContext dsl;

	public OrgViews(DSLContext dsl) {
		this.dsl = dsl;
	}

	/** 全量未删组织的 deptId → 完整路径映射（祖先链 name 以 / 连接）。 */
	public Map<String, String> buildDeptPathMap() {
		var rows = dsl.select(DEPTS.ID, DEPTS.PARENT_ID, DEPTS.NAME)
				.from(DEPTS)
				.where(DEPTS.DELETED_AT.isNull())
				.fetch();
		Map<String, String> parentMap = new HashMap<>();
		Map<String, String> nameMap = new HashMap<>();
		Map<String, String> pathMap = new HashMap<>();
		for (var row : rows) {
			parentMap.put(row.value1(), row.value2());
			nameMap.put(row.value1(), row.value3());
		}
		for (var row : rows) {
			buildPath(row.value1(), parentMap, nameMap, pathMap);
		}
		return pathMap;
	}

	private static String buildPath(String id, Map<String, String> parentMap,
			Map<String, String> nameMap, Map<String, String> pathMap) {
		String cached = pathMap.get(id);
		if (cached != null) {
			return cached;
		}
		List<String> segments = new ArrayList<>();
		String cursor = id;
		Set<String> seen = new HashSet<>();
		while (cursor != null && !seen.contains(cursor)) {
			seen.add(cursor);
			segments.add(0, nameMap.getOrDefault(cursor, ""));
			cursor = parentMap.get(cursor);
		}
		String path = String.join("/", segments);
		for (String segId : seen) {
			pathMap.put(segId, path);
		}
		return path;
	}

	/** 收集组织及其全部下级组织 ID（未删除；递归 CTE）。 */
	public List<String> collectDeptSubtreeIds(String deptId) {
		return collectDeptSubtreeIds(deptId, dsl);
	}

	/** 事务内版本：同源连接上下文（公告通知写入必须读到未提交的范围行）。 */
	public List<String> collectDeptSubtreeIds(String deptId, DSLContext ctx) {
		return ctx.resultQuery("""
				WITH RECURSIVE dept_tree AS (
				  SELECT id FROM depts WHERE id = ? AND deleted_at IS NULL
				  UNION ALL
				  SELECT d.id FROM depts d
				    INNER JOIN dept_tree dt ON d.parent_id = dt.id
				  WHERE d.deleted_at IS NULL
				)
				SELECT id FROM dept_tree
				""", deptId).fetchInto(String.class);
	}

	/** 公告发布范围输入（scopeType：dept / post / user）。 */
	public record ScopeInput(String scopeType, String targetId) {
	}

	/**
	 * 校验公告发布范围目标：dept / post / user 三类目标须存在（未删除），
	 * 无效时抛 400 VALIDATION_ERROR（与 Nest 的 assertScopeTargets 同口径）。
	 */
	public void assertScopeTargets(List<ScopeInput> scopes) {
		if (scopes == null || scopes.isEmpty()) {
			return;
		}
		List<String> invalid = new ArrayList<>();
		List<String> deptIds = scopes.stream().filter(s -> "dept".equals(s.scopeType()))
				.map(ScopeInput::targetId).toList();
		List<String> postIds = scopes.stream().filter(s -> "post".equals(s.scopeType()))
				.map(ScopeInput::targetId).toList();
		List<String> userIds = scopes.stream().filter(s -> "user".equals(s.scopeType()))
				.map(ScopeInput::targetId).toList();

		if (!deptIds.isEmpty()) {
			Set<String> valid = new HashSet<>(dsl.select(DEPTS.ID).from(DEPTS)
					.where(DEPTS.DELETED_AT.isNull().and(DEPTS.ID.in(deptIds))).fetch(DEPTS.ID));
			for (String id : deptIds) {
				if (!valid.contains(id)) {
					invalid.add("组织:" + id);
				}
			}
		}
		if (!postIds.isEmpty()) {
			Set<String> valid = new HashSet<>(dsl.select(POSTS.ID).from(POSTS)
					.where(POSTS.DELETED_AT.isNull().and(POSTS.ID.in(postIds))).fetch(POSTS.ID));
			for (String id : postIds) {
				if (!valid.contains(id)) {
					invalid.add("岗位:" + id);
				}
			}
		}
		if (!userIds.isEmpty()) {
			Set<String> valid = new HashSet<>(dsl.select(USERS.ID).from(USERS)
					.where(USERS.DELETED_AT.isNull().and(USERS.ID.in(userIds))).fetch(USERS.ID));
			for (String id : userIds) {
				if (!valid.contains(id)) {
					invalid.add("人员:" + id);
				}
			}
		}
		if (!invalid.isEmpty()) {
			throw new BusinessException(400, "VALIDATION_ERROR", "发布范围目标不存在: " + String.join(", ", invalid));
		}
	}

	/**
	 * 解析公告发布范围内的全部用户 ID（三粒度并集去重，仅未删除用户）：
	 * dept 递归子树用户 + post 关联用户 + user 直接指定用户。用于可见性校验、
	 * 范围总人数统计与新公告通知写入（可传事务 ctx 读到未提交范围行）。
	 */
	public List<String> resolveScopeUserIds(List<ScopeInput> scopes) {
		return resolveScopeUserIds(scopes, dsl);
	}

	public List<String> resolveScopeUserIds(List<ScopeInput> scopes, DSLContext ctx) {
		LinkedHashSet<String> collected = new LinkedHashSet<>();
		if (scopes == null || scopes.isEmpty()) {
			return new ArrayList<>(collected);
		}
		List<String> deptIds = scopes.stream().filter(s -> "dept".equals(s.scopeType()))
				.map(ScopeInput::targetId).toList();
		List<String> postIds = scopes.stream().filter(s -> "post".equals(s.scopeType()))
				.map(ScopeInput::targetId).toList();
		List<String> userIds = scopes.stream().filter(s -> "user".equals(s.scopeType()))
				.map(ScopeInput::targetId).toList();

		if (!deptIds.isEmpty()) {
			Set<String> subtreeIds = new LinkedHashSet<>();
			for (String deptId : deptIds) {
				subtreeIds.addAll(collectDeptSubtreeIds(deptId, ctx));
			}
			if (!subtreeIds.isEmpty()) {
				collected.addAll(ctx.select(USERS.ID).from(USERS)
						.where(USERS.DELETED_AT.isNull().and(USERS.DEPT_ID.in(subtreeIds)))
						.fetch(USERS.ID));
			}
		}
		if (!postIds.isEmpty()) {
			collected.addAll(ctx.select(USERS.ID).from(USER_POSTS)
					.join(USERS).on(USER_POSTS.USER_ID.eq(USERS.ID).and(USERS.DELETED_AT.isNull()))
					.where(USER_POSTS.POST_ID.in(postIds))
					.fetch(USERS.ID));
		}
		if (!userIds.isEmpty()) {
			collected.addAll(ctx.select(USERS.ID).from(USERS)
					.where(USERS.DELETED_AT.isNull().and(USERS.ID.in(userIds)))
					.fetch(USERS.ID));
		}
		return new ArrayList<>(collected);
	}

	/** 用户在职判定 SQL 片段（未删除且未离职；employment_status NULL 视为在职）。 */
	public static Condition employedUserFilter(Users users) {
		return users.DELETED_AT.isNull()
				.and(users.EMPLOYMENT_STATUS.isNull().or(users.EMPLOYMENT_STATUS.ne("resigned")));
	}

	/** 校验所属组织：存在、未删除且启用（停用组织不可关联新数据）→ 400 DEPT_NOT_FOUND。 */
	public void assertValidDeptId(String deptId) {
		var row = dsl.selectFrom(DEPTS)
				.where(DEPTS.ID.eq(deptId).and(DEPTS.DELETED_AT.isNull()))
				.fetchOne();
		if (row == null || !"enabled".equals(row.getStatus())) {
			throw new BusinessException(400, "DEPT_NOT_FOUND", "所属组织不存在或已停用");
		}
	}

	/** 校验岗位 id 全部有效（存在、未删除且启用）→ 400 VALIDATION_ERROR。 */
	public void assertValidPostIds(List<String> postIds) {
		if (postIds == null || postIds.isEmpty()) {
			return;
		}
		var rows = dsl.select(POSTS.ID, POSTS.STATUS)
				.from(POSTS)
				.where(POSTS.DELETED_AT.isNull().and(POSTS.ID.in(postIds)))
				.fetch();
		Set<String> validIds = new HashSet<>();
		for (var row : rows) {
			if ("enabled".equals(row.value2())) {
				validIds.add(row.value1());
			}
		}
		List<String> invalid = postIds.stream().filter(id -> !validIds.contains(id)).toList();
		if (!invalid.isEmpty()) {
			throw new BusinessException(400, "VALIDATION_ERROR", "岗位不存在或已停用: " + String.join(", ", invalid));
		}
	}

	/**
	 * 批量装载通讯录摘要：userId → { deptId, deptPath, mainPostId, mainPostName }。
	 * deptPath 依赖全量组织路径映射；主岗取 user_posts.is_main 的那条（岗位未删除才算有效）。
	 */
	public Map<String, DirectoryExtras> loadDirectoryExtras(List<String> userIds) {
		Map<String, DirectoryExtras> map = new HashMap<>();
		if (userIds == null || userIds.isEmpty()) {
			return map;
		}
		var userRows = dsl.select(USERS.ID, USERS.DEPT_ID)
				.from(USERS)
				.where(USERS.ID.in(userIds))
				.fetch();
		Map<String, String> deptPathMap = buildDeptPathMap();
		for (var row : userRows) {
			String deptId = row.value2();
			String path = deptId == null ? null : deptPathMap.get(deptId);
			map.put(row.value1(), new DirectoryExtras(deptId, path, null, null));
		}
		var mainRows = dsl.select(USER_POSTS.USER_ID, POSTS.ID, POSTS.NAME)
				.from(USER_POSTS)
				.join(POSTS).on(USER_POSTS.POST_ID.eq(POSTS.ID).and(POSTS.DELETED_AT.isNull()))
				.where(USER_POSTS.USER_ID.in(userIds).and(USER_POSTS.IS_MAIN.eq(Boolean.TRUE)))
				.fetch();
		for (var row : mainRows) {
			DirectoryExtras existing = map.get(row.value1());
			if (existing != null) {
				map.put(row.value1(), new DirectoryExtras(existing.deptId(), existing.deptPath(), row.value2(), row.value3()));
			}
		}
		return map;
	}

	/** 在职状态归一：存量 NULL 按在职输出。 */
	public static String normalizeEmploymentStatus(String value) {
		return "resigned".equals(value) ? "resigned" : "employed";
	}
}
