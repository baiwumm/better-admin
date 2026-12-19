package cc.betteradmin.notice;

import java.text.Collator;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import org.jooq.Condition;
import org.jooq.DSLContext;
import org.jooq.Field;
import org.jooq.OrderField;
import org.jooq.impl.DSL;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import cc.betteradmin.common.BusinessException;
import cc.betteradmin.common.Ids;
import cc.betteradmin.common.Permissions;
import cc.betteradmin.common.RequestBodies;
import cc.betteradmin.common.org.OrgViews;
import cc.betteradmin.jooq.tables.Depts;
import cc.betteradmin.jooq.tables.NoticeReadRecords;
import cc.betteradmin.jooq.tables.NoticeRemindLogs;
import cc.betteradmin.jooq.tables.NoticeScopes;
import cc.betteradmin.jooq.tables.Notices;
import cc.betteradmin.jooq.tables.Notifications;
import cc.betteradmin.jooq.tables.Posts;
import cc.betteradmin.jooq.tables.UserPosts;
import cc.betteradmin.jooq.tables.Users;
import cc.betteradmin.jooq.tables.records.NoticeScopesRecord;
import cc.betteradmin.jooq.tables.records.NoticesRecord;
import cc.betteradmin.logs.LogsWriter;
import cc.betteradmin.model.AuthUser;
import cc.betteradmin.model.Notice;
import cc.betteradmin.model.NoticeCreateRequest;
import cc.betteradmin.model.NoticeDetail;
import cc.betteradmin.model.NoticeReadStatEntry;
import cc.betteradmin.model.NoticeReader;
import cc.betteradmin.model.NoticeScope;
import cc.betteradmin.model.NoticeScopeType;
import cc.betteradmin.model.NoticeUpdateRequest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 公告领域服务——与 Nest 的 modules/notice/notice.service.ts 同逻辑：
 * 状态机（draft / published / withdrawn）、发布范围三粒度动态解析（组织递归子树 /
 * 岗位关联 / 直接人员，取并集去重）、管理列表置顶恒在前 + 排序白名单 + 批量统计与
 * 最近已读 3 人窗口函数、我的公告（可见性三段 UNION + 已读筛选 + 置顶/时间降序）、
 * 详情可见性（管理位 / 范围 / 站内信凭证）与自动记首读、范围校验、催办 24h 频控、
 * 定时发布扫描。敏感/软删口径逐处对照 Nest，不做统一全局过滤。
 */
@Service
public class NoticesService {

	private static final Logger log = LoggerFactory.getLogger(NoticesService.class);
	private static final Notices NOTICES = Notices.NOTICES;
	private static final NoticeScopes NOTICE_SCOPES = NoticeScopes.NOTICE_SCOPES;
	private static final NoticeReadRecords NOTICE_READ_RECORDS = NoticeReadRecords.NOTICE_READ_RECORDS;
	private static final NoticeRemindLogs NOTICE_REMIND_LOGS = NoticeRemindLogs.NOTICE_REMIND_LOGS;
	private static final Notifications NOTIFICATIONS = Notifications.NOTIFICATIONS;
	private static final Users USERS = Users.USERS;
	private static final Depts DEPTS = Depts.DEPTS;
	private static final Posts POSTS = Posts.POSTS;
	private static final UserPosts USER_POSTS = UserPosts.USER_POSTS;

	private static final String SUPER_ADMIN_POSITIVE = "9223372036854775807";
	private static final Set<String> SORTABLE_COLUMNS = Set.of("title", "status", "publishTime", "createdAt", "updatedAt");
	private static final int REMIND_WINDOW_HOURS = 24;

	private final DSLContext dsl;
	private final OrgViews orgViews;
	private final LogsWriter logsWriter;
	private final ObjectMapper objectMapper = new ObjectMapper();

	public NoticesService(DSLContext dsl, OrgViews orgViews, LogsWriter logsWriter) {
		this.dsl = dsl;
		this.orgViews = orgViews;
		this.logsWriter = logsWriter;
	}

	/* ------------------------------------------------------------------ */
	/* 通用小件                                                            */
	/* ------------------------------------------------------------------ */

	private void writeLog(String action, String operatorId, Object detail) {
		try {
			String json = detail == null ? null : objectMapper.writeValueAsString(detail);
			logsWriter.recordOperationLog(action, operatorId, json);
		} catch (Exception e) {
			log.error("[notices] 写入日志失败", e);
		}
	}

	private static Map<String, Object> mapOf(Object... kv) {
		Map<String, Object> map = new LinkedHashMap<>();
		for (int i = 0; i + 1 < kv.length; i += 2) {
			map.put(String.valueOf(kv[i]), kv[i + 1]);
		}
		return map;
	}

	private static boolean isSuperAdmin(AuthUser user) {
		String bits = user == null ? null : user.getPermissions();
		return "-1".equals(bits) || SUPER_ADMIN_POSITIVE.equals(bits);
	}

	private static long userBits(AuthUser user) {
		if (user == null || user.getPermissions() == null) {
			return 0L;
		}
		try {
			return Long.parseLong(user.getPermissions());
		} catch (NumberFormatException e) {
			return 0L;
		}
	}

	private void assertPageSize(Integer pageSize) {
		if (pageSize != null && pageSize != 10 && pageSize != 20 && pageSize != 30 && pageSize != 40 && pageSize != 50) {
			throw BusinessException.validation();
		}
	}

	/** 公告 HTML → 通知摘要纯文本（剥标签 + 解常见实体 + 折叠空白 + 截断）。与 Nest 同序。 */
	static String summarizeNoticeContent(String html, int max) {
		String text = html
				.replaceAll("<[^<>]*>", " ")
				.replaceAll("(?i)&nbsp;", " ")
				.replaceAll("(?i)&lt;", "<")
				.replaceAll("(?i)&gt;", ">")
				.replaceAll("(?i)&quot;", "\"")
				.replaceAll("(?i)&amp;", "&")
				.replaceAll("\\s+", " ")
				.trim();
		return text.length() > max ? text.substring(0, max) + "…" : text;
	}

	/** 编辑/删除/撤回/催办保护：发布人本人或 super_admin。 */
	private void assertNoticeOperator(NoticesRecord notice, AuthUser user) {
		if (notice.getPublisherId() != null && notice.getPublisherId().equals(user.getId())) {
			return;
		}
		if (isSuperAdmin(user)) {
			return;
		}
		throw new BusinessException(403, "NOTICE_NOT_PUBLISHER", "仅发布人本人或超级管理员可操作该公告");
	}

	private static NoticeScopeType scopeTypeOf(String value) {
		return NoticeScopeType.fromValue(value);
	}

	private static List<OrgViews.ScopeInput> toScopeInputs(List<NoticeScope> targets) {
		List<OrgViews.ScopeInput> inputs = new ArrayList<>();
		if (targets == null) {
			return inputs;
		}
		for (NoticeScope target : targets) {
			if (target == null || target.getScopeType() == null || target.getTargetId() == null) {
				throw BusinessException.validation();
			}
			inputs.add(new OrgViews.ScopeInput(target.getScopeType().getValue(), target.getTargetId()));
		}
		return inputs;
	}

	/* ------------------------------------------------------------------ */
	/* 范围 / 统计 / 已读人员                                              */
	/* ------------------------------------------------------------------ */

	public record NoticeStats(int readCount, int totalCount, Float readRate) {
	}

	private static NoticeStats statsOfRead(int readCount, int totalCount) {
		if (totalCount == 0) {
			return new NoticeStats(0, 0, null);
		}
		float rate = (float) (Math.round(((double) readCount / totalCount) * 10000.0) / 100.0);
		return new NoticeStats(readCount, totalCount, rate);
	}

	private List<OrgViews.ScopeInput> loadScopeInputs(String noticeId) {
		var rows = dsl.select(NOTICE_SCOPES.SCOPE_TYPE, NOTICE_SCOPES.TARGET_ID)
				.from(NOTICE_SCOPES)
				.where(NOTICE_SCOPES.NOTICE_ID.eq(noticeId))
				.fetch();
		List<OrgViews.ScopeInput> inputs = new ArrayList<>();
		for (var row : rows) {
			inputs.add(new OrgViews.ScopeInput(row.value1(), row.value2()));
		}
		return inputs;
	}

	private NoticeStats computeStats(String noticeId) {
		List<String> userIds = orgViews.resolveScopeUserIds(loadScopeInputs(noticeId));
		int totalCount = userIds.size();
		if (totalCount == 0) {
			return new NoticeStats(0, 0, null);
		}
		long readCount = dsl.select(DSL.count())
				.from(NOTICE_READ_RECORDS)
				.where(NOTICE_READ_RECORDS.NOTICE_ID.eq(noticeId)
						.and(NOTICE_READ_RECORDS.USER_ID.in(userIds)))
				.fetchOne(0, long.class);
		return statsOfRead((int) readCount, totalCount);
	}

	/** 管理列表批量统计（口径与逐条 computeStats 完全一致，页内一次查询而非逐行 N+1）。 */
	private Map<String, NoticeStats> computeStatsBatch(List<String> noticeIds) {
		Map<String, NoticeStats> result = new HashMap<>();
		if (noticeIds.isEmpty()) {
			return result;
		}
		Map<String, Integer> readCounts = new HashMap<>();
		Map<String, Integer> totalCounts = new HashMap<>();
		for (String id : noticeIds) {
			readCounts.put(id, 0);
			totalCounts.put(id, 0);
		}

		var scopeRows = dsl.selectFrom(NOTICE_SCOPES)
				.where(NOTICE_SCOPES.NOTICE_ID.in(noticeIds))
				.fetch();
		Map<String, List<OrgViews.ScopeInput>> scopesByNotice = new HashMap<>();
		for (String id : noticeIds) {
			scopesByNotice.put(id, new ArrayList<>());
		}
		Set<String> allDeptIds = new LinkedHashSet<>();
		Set<String> allPostIds = new LinkedHashSet<>();
		Set<String> allUserIds = new LinkedHashSet<>();
		for (var r : scopeRows) {
			scopesByNotice.computeIfAbsent(r.getNoticeId(), k -> new ArrayList<>())
					.add(new OrgViews.ScopeInput(r.getScopeType(), r.getTargetId()));
			if ("dept".equals(r.getScopeType())) {
				allDeptIds.add(r.getTargetId());
			} else if ("post".equals(r.getScopeType())) {
				allPostIds.add(r.getTargetId());
			} else {
				allUserIds.add(r.getTargetId());
			}
		}

		Map<String, List<String>> subtreeByDept = new HashMap<>();
		for (String deptId : allDeptIds) {
			subtreeByDept.put(deptId, orgViews.collectDeptSubtreeIds(deptId));
		}

		Map<String, Set<String>> usersByDept = new HashMap<>();
		Set<String> allSubtreeIds = new LinkedHashSet<>();
		for (List<String> ids : subtreeByDept.values()) {
			allSubtreeIds.addAll(ids);
		}
		if (!allSubtreeIds.isEmpty()) {
			var rows = dsl.select(USERS.ID, USERS.DEPT_ID)
					.from(USERS)
					.where(USERS.DELETED_AT.isNull().and(USERS.DEPT_ID.in(allSubtreeIds)))
					.fetch();
			for (var r : rows) {
				String deptId = r.value2();
				if (deptId == null) {
					continue;
				}
				usersByDept.computeIfAbsent(deptId, k -> new LinkedHashSet<>()).add(r.value1());
			}
		}

		Map<String, Set<String>> usersByPost = new HashMap<>();
		if (!allPostIds.isEmpty()) {
			var rows = dsl.select(USER_POSTS.USER_ID, USER_POSTS.POST_ID)
					.from(USER_POSTS)
					.join(USERS).on(USER_POSTS.USER_ID.eq(USERS.ID).and(USERS.DELETED_AT.isNull()))
					.where(USER_POSTS.POST_ID.in(allPostIds))
					.fetch();
			for (var r : rows) {
				usersByPost.computeIfAbsent(r.value2(), k -> new LinkedHashSet<>()).add(r.value1());
			}
		}

		Set<String> validDirectUsers = new LinkedHashSet<>();
		if (!allUserIds.isEmpty()) {
			validDirectUsers.addAll(dsl.select(USERS.ID).from(USERS)
					.where(USERS.DELETED_AT.isNull().and(USERS.ID.in(allUserIds)))
					.fetch(USERS.ID));
		}

		Map<String, Set<String>> scopeUsersByNotice = new HashMap<>();
		Set<String> unionUsers = new LinkedHashSet<>();
		for (String id : noticeIds) {
			Set<String> users0 = new LinkedHashSet<>();
			for (OrgViews.ScopeInput s : scopesByNotice.getOrDefault(id, List.of())) {
				if ("dept".equals(s.scopeType())) {
					for (String deptId : subtreeByDept.getOrDefault(s.targetId(), List.of())) {
						users0.addAll(usersByDept.getOrDefault(deptId, Set.of()));
					}
				} else if ("post".equals(s.scopeType())) {
					users0.addAll(usersByPost.getOrDefault(s.targetId(), Set.of()));
				} else if (validDirectUsers.contains(s.targetId())) {
					users0.add(s.targetId());
				}
			}
			scopeUsersByNotice.put(id, users0);
			unionUsers.addAll(users0);
		}

		if (!unionUsers.isEmpty()) {
			var readRows = dsl.select(NOTICE_READ_RECORDS.NOTICE_ID, NOTICE_READ_RECORDS.USER_ID)
					.from(NOTICE_READ_RECORDS)
					.where(NOTICE_READ_RECORDS.NOTICE_ID.in(noticeIds)
							.and(NOTICE_READ_RECORDS.USER_ID.in(unionUsers)))
					.fetch();
			for (var r : readRows) {
				Set<String> scope = scopeUsersByNotice.get(r.value1());
				if (scope != null && scope.contains(r.value2())) {
					readCounts.merge(r.value1(), 1, Integer::sum);
				}
			}
		}

		for (String id : noticeIds) {
			int total = scopeUsersByNotice.getOrDefault(id, Set.of()).size();
			result.put(id, statsOfRead(readCounts.getOrDefault(id, 0), total));
		}
		return result;
	}

	/** 范围目标名称映射（dept / post / user 三组批量查询）。 */
	private Map<String, String> loadTargetNames(List<NoticeScopesRecord> rows) {
		Map<String, String> names = new HashMap<>();
		List<String> deptIds = rows.stream().filter(r -> "dept".equals(r.getScopeType()))
				.map(NoticeScopesRecord::getTargetId).distinct().toList();
		List<String> postIds = rows.stream().filter(r -> "post".equals(r.getScopeType()))
				.map(NoticeScopesRecord::getTargetId).distinct().toList();
		List<String> userIds = rows.stream().filter(r -> "user".equals(r.getScopeType()))
				.map(NoticeScopesRecord::getTargetId).distinct().toList();
		if (!deptIds.isEmpty()) {
			dsl.select(DEPTS.ID, DEPTS.NAME).from(DEPTS).where(DEPTS.ID.in(deptIds)).fetch()
					.forEach(r -> names.put("d:" + r.value1(), r.value2()));
		}
		if (!postIds.isEmpty()) {
			dsl.select(POSTS.ID, POSTS.NAME).from(POSTS).where(POSTS.ID.in(postIds)).fetch()
					.forEach(r -> names.put("p:" + r.value1(), r.value2()));
		}
		if (!userIds.isEmpty()) {
			dsl.select(USERS.ID, USERS.DISPLAY_NAME).from(USERS).where(USERS.ID.in(userIds)).fetch()
					.forEach(r -> names.put("u:" + r.value1(), r.value2()));
		}
		return names;
	}

	private static NoticeScope toScopeView(NoticeScopesRecord row, Map<String, String> names) {
		NoticeScope view = new NoticeScope();
		NoticeScopeType type = scopeTypeOf(row.getScopeType());
		view.setScopeType(type);
		view.setTargetId(row.getTargetId());
		String targetName = null;
		if (type == NoticeScopeType.DEPT) {
			targetName = names.get("d:" + row.getTargetId());
		}
		if (targetName == null) {
			targetName = names.get("p:" + row.getTargetId());
		}
		if (targetName == null) {
			targetName = names.get("u:" + row.getTargetId());
		}
		view.setTargetName(targetName);
		return view;
	}

	private List<NoticeScope> loadScopes(String noticeId) {
		var rows = dsl.selectFrom(NOTICE_SCOPES)
				.where(NOTICE_SCOPES.NOTICE_ID.eq(noticeId))
				.orderBy(NOTICE_SCOPES.CREATED_AT.asc())
				.fetch();
		if (rows.isEmpty()) {
			return new ArrayList<>();
		}
		Map<String, String> names = loadTargetNames(rows);
		return rows.stream().map(r -> toScopeView(r, names)).collect(Collectors.toCollection(ArrayList::new));
	}

	private Map<String, List<NoticeScope>> loadScopesBatch(List<String> noticeIds) {
		Map<String, List<NoticeScope>> map = new HashMap<>();
		if (noticeIds.isEmpty()) {
			return map;
		}
		for (String id : noticeIds) {
			map.put(id, new ArrayList<>());
		}
		var rows = dsl.selectFrom(NOTICE_SCOPES)
				.where(NOTICE_SCOPES.NOTICE_ID.in(noticeIds))
				.orderBy(NOTICE_SCOPES.CREATED_AT.asc())
				.fetch();
		if (rows.isEmpty()) {
			return map;
		}
		Map<String, String> names = loadTargetNames(rows);
		for (var r : rows) {
			List<NoticeScope> list = map.get(r.getNoticeId());
			if (list != null) {
				list.add(toScopeView(r, names));
			}
		}
		return map;
	}

	/** 批量装载多条公告的最近已读人员（窗口函数每组取 3 条）。 */
	private Map<String, List<NoticeReader>> loadReadersBatch(List<String> noticeIds) {
		Map<String, List<NoticeReader>> map = new HashMap<>();
		if (noticeIds.isEmpty()) {
			return map;
		}
		for (String id : noticeIds) {
			map.put(id, new ArrayList<>());
		}
		String placeholders = String.join(", ", java.util.Collections.nCopies(noticeIds.size(), "?"));
		String sql = "SELECT t.notice_id, t.user_id, t.display_name, t.avatar FROM ("
				+ "SELECT rr.notice_id, rr.user_id, u.display_name, u.avatar, "
				+ "row_number() OVER (PARTITION BY rr.notice_id ORDER BY rr.read_at DESC, rr.user_id) AS rn "
				+ "FROM notice_read_records rr INNER JOIN users u ON u.id = rr.user_id "
				+ "WHERE rr.notice_id IN (" + placeholders + ") ) t "
				+ "WHERE t.rn <= 3 ORDER BY t.notice_id, t.rn";
		var rows = dsl.resultQuery(sql, noticeIds.toArray()).fetch();
		for (var row : rows) {
			List<NoticeReader> list = map.get(row.get("notice_id", String.class));
			if (list != null) {
				NoticeReader reader = new NoticeReader();
				reader.setId(row.get("user_id", String.class));
				reader.setName(row.get("display_name", String.class));
				reader.setAvatar(row.get("avatar", String.class));
				list.add(reader);
			}
		}
		return map;
	}

	/* ------------------------------------------------------------------ */
	/* 站内信写入                                                          */
	/* ------------------------------------------------------------------ */

	/** 给范围内全员写站内信（新公告发布）；create 时传事务 ctx 与公告/范围写入原子化。 */
	public int notifyScopePublish(DSLContext ctx, String noticeId, String title, String content) {
		String summary = content != null ? summarizeNoticeContent(content, 140) : null;
		List<String> userIds = orgViews.resolveScopeUserIds(loadScopeInputs(ctx, noticeId), ctx);
		if (userIds.isEmpty()) {
			return 0;
		}
		OffsetDateTime now = OffsetDateTime.now();
		for (String recipientId : userIds) {
			ctx.insertInto(NOTIFICATIONS)
					.set(NOTIFICATIONS.ID, Ids.nextId())
					.set(NOTIFICATIONS.RECIPIENT_ID, recipientId)
					.set(NOTIFICATIONS.TYPE, "notice_publish")
					.set(NOTIFICATIONS.TITLE, title)
					.set(NOTIFICATIONS.CONTENT, summary)
					.set(NOTIFICATIONS.LINK, "/org/notices/" + noticeId)
					.set(NOTIFICATIONS.CREATED_AT, now)
					.execute();
		}
		return userIds.size();
	}

	private List<OrgViews.ScopeInput> loadScopeInputs(DSLContext ctx, String noticeId) {
		var rows = ctx.select(NOTICE_SCOPES.SCOPE_TYPE, NOTICE_SCOPES.TARGET_ID)
				.from(NOTICE_SCOPES)
				.where(NOTICE_SCOPES.NOTICE_ID.eq(noticeId))
				.fetch();
		List<OrgViews.ScopeInput> inputs = new ArrayList<>();
		for (var row : rows) {
			inputs.add(new OrgViews.ScopeInput(row.value1(), row.value2()));
		}
		return inputs;
	}

	/* ------------------------------------------------------------------ */
	/* 管理列表 / 我的公告                                                  */
	/* ------------------------------------------------------------------ */

	public record ListResult(List<Notice> data, int page, int pageSize, long total) {
	}

	private Notice toNoticeView(org.jooq.Record row, List<NoticeScope> scopes, List<NoticeReader> readers,
			NoticeStats stats, OffsetDateTime myReadAt) {
		Notice view = new Notice();
		view.setId(row.get(NOTICES.ID));
		view.setTitle(row.get(NOTICES.TITLE));
		view.setPublisherId(row.get(NOTICES.PUBLISHER_ID));
		view.setPublisherName(row.get(USERS.DISPLAY_NAME));
		view.setPublisherEmail(row.get(USERS.EMAIL));
		view.setPublisherAvatar(row.get(USERS.AVATAR));
		view.setIsTop(row.get(NOTICES.IS_TOP));
		view.setStatus(Notice.StatusEnum.fromValue(row.get(NOTICES.STATUS)));
		view.setPublishTime(row.get(NOTICES.PUBLISH_TIME));
		view.setScopeCount(scopes.size());
		view.setScopes(scopes);
		view.setReaders(readers);
		view.setReadCount(stats.readCount());
		view.setTotalCount(stats.totalCount());
		view.setReadRate(stats.readRate());
		view.setMyReadAt(myReadAt);
		view.setCreatedAt(row.get(NOTICES.CREATED_AT));
		view.setUpdatedAt(row.get(NOTICES.UPDATED_AT));
		return view;
	}

	/** 管理列表（分页 + keyword + status；置顶在前；当页批量统计/范围/最近已读）。 */
	public ListResult findAll(Integer page, Integer pageSize, String keyword, String status, String sort, String order) {
		int p = page == null || page < 1 ? 1 : page;
		int ps = pageSize == null ? 10 : pageSize;
		assertPageSize(pageSize);
		if (status != null && !status.isBlank()
				&& !List.of("draft", "published", "withdrawn").contains(status)) {
			throw BusinessException.validation();
		}

		List<Condition> conditions = new ArrayList<>();
		conditions.add(NOTICES.DELETED_AT.isNull());
		String normalizedKeyword = keyword == null ? null : keyword.trim();
		if (normalizedKeyword != null && !normalizedKeyword.isEmpty()) {
			conditions.add(DSL.condition("{0} ILIKE {1}", NOTICES.TITLE, DSL.val("%" + normalizedKeyword + "%")));
		}
		if (status != null && !status.isBlank()) {
			conditions.add(NOTICES.STATUS.eq(status));
		}
		Condition where = DSL.and(conditions);

		long total = dsl.select(DSL.count()).from(NOTICES).where(where).fetchOne(0, long.class);

		String sortCol = sort != null && SORTABLE_COLUMNS.contains(sort) ? sort : "createdAt";
		boolean asc = "asc".equals(order);
		Field<?> primary = switch (sortCol) {
			case "title" -> NOTICES.TITLE;
			case "status" -> NOTICES.STATUS;
			case "publishTime" -> NOTICES.PUBLISH_TIME;
			case "updatedAt" -> NOTICES.UPDATED_AT;
			default -> NOTICES.CREATED_AT;
		};
		List<OrderField<?>> orderBy = new ArrayList<>();
		orderBy.add(NOTICES.IS_TOP.desc());
		orderBy.add(asc ? primary.asc() : primary.desc());
		if (!"createdAt".equals(sortCol)) {
			orderBy.add(NOTICES.CREATED_AT.desc());
		}
		orderBy.add(NOTICES.ID.desc());

		var rows = dsl.select(NOTICES.ID, NOTICES.TITLE, NOTICES.PUBLISHER_ID, USERS.DISPLAY_NAME, USERS.EMAIL,
				USERS.AVATAR, NOTICES.IS_TOP, NOTICES.STATUS, NOTICES.PUBLISH_TIME, NOTICES.CREATED_AT,
				NOTICES.UPDATED_AT)
				.from(NOTICES)
				.leftJoin(USERS).on(NOTICES.PUBLISHER_ID.eq(USERS.ID))
				.where(where)
				.orderBy(orderBy)
				.limit(ps)
				.offset((long) (p - 1) * ps)
				.fetch();

		List<String> noticeIds = rows.stream().map(r -> r.get(NOTICES.ID)).toList();
		Map<String, List<NoticeScope>> scopesByNotice = loadScopesBatch(noticeIds);
		Map<String, List<NoticeReader>> readersByNotice = loadReadersBatch(noticeIds);
		Map<String, NoticeStats> statsByNotice = computeStatsBatch(noticeIds);

		List<Notice> data = new ArrayList<>();
		for (var row : rows) {
			String id = row.get(NOTICES.ID);
			List<NoticeScope> scopes = scopesByNotice.getOrDefault(id, List.of());
			NoticeStats stats = statsByNotice.getOrDefault(id, new NoticeStats(0, 0, null));
			Notice view = toNoticeView(row, scopes, readersByNotice.getOrDefault(id, List.of()), stats, null);
			view.setContent(null);
			data.add(view);
		}
		return new ListResult(data, p, ps, total);
	}

	/** 我的公告（全员消费端）：范围内已发布，置顶在前、发布时间降序。 */
	public ListResult findMine(String userId, Integer page, Integer pageSize, String keyword, String readStatus) {
		int p = page == null || page < 1 ? 1 : page;
		int ps = pageSize == null ? 10 : pageSize;
		assertPageSize(pageSize);
		String readFilter = readStatus == null ? "all" : readStatus;
		if (!List.of("all", "read", "unread").contains(readFilter)) {
			throw BusinessException.validation();
		}
		String normalizedKeyword = keyword == null ? null : keyword.trim();
		String keywordPattern = normalizedKeyword != null && !normalizedKeyword.isEmpty()
				? "%" + normalizedKeyword + "%"
				: null;
		String readFilterSql = "read".equals(readFilter) ? "rr.read_at IS NOT NULL"
				: "unread".equals(readFilter) ? "rr.read_at IS NULL" : "TRUE";
		String keywordFilterSql = keywordPattern != null ? "n.title ILIKE ?" : "TRUE";
		String scopeUnionSql = "SELECT notice_id FROM notice_scopes WHERE scope_type = 'user' AND target_id = ? "
				+ "UNION SELECT notice_id FROM notice_scopes WHERE scope_type = 'post' "
				+ "AND target_id IN (SELECT post_id FROM user_posts WHERE user_id = ?) "
				+ "UNION SELECT notice_id FROM notice_scopes WHERE scope_type = 'dept' AND target_id IN ("
				+ "WITH RECURSIVE dept_tree AS ("
				// 祖先链（含自身）：上级部门发布的公告对子部门成员也可见；
				// 不能反向向下展开子树（那会让上级公告对下级成员不可见）。
				+ "SELECT id, parent_id FROM depts WHERE id = (SELECT dept_id FROM users WHERE id = ?) "
				+ "AND deleted_at IS NULL "
				+ "UNION ALL SELECT d.id, d.parent_id FROM depts d INNER JOIN dept_tree dt ON d.id = dt.parent_id "
				+ "WHERE d.deleted_at IS NULL) SELECT id FROM dept_tree)";

		String visibleSql = "SELECT DISTINCT n.id, n.is_top, n.publish_time FROM notices n "
				+ "LEFT JOIN notice_read_records rr ON rr.notice_id = n.id AND rr.user_id = ? "
				+ "WHERE n.deleted_at IS NULL AND n.status = 'published' AND " + readFilterSql + " AND "
				+ keywordFilterSql + " AND n.id IN (" + scopeUnionSql + ") "
				+ "ORDER BY n.is_top DESC, n.publish_time DESC LIMIT ? OFFSET ?";
		List<Object> visibleBinds = new ArrayList<>();
		visibleBinds.add(userId);
		if (keywordPattern != null) {
			visibleBinds.add(keywordPattern);
		}
		visibleBinds.add(userId);
		visibleBinds.add(userId);
		visibleBinds.add(userId);
		visibleBinds.add(ps);
		visibleBinds.add((long) (p - 1) * ps);
		var visibleRows = dsl.resultQuery(visibleSql, visibleBinds.toArray()).fetch();
		List<String> ids = visibleRows.stream().map(r -> r.get("id", String.class)).toList();

		String totalSql = "SELECT COUNT(DISTINCT n.id)::int AS total FROM notices n "
				+ "LEFT JOIN notice_read_records rr ON rr.notice_id = n.id AND rr.user_id = ? "
				+ "WHERE n.deleted_at IS NULL AND n.status = 'published' AND " + readFilterSql + " AND "
				+ keywordFilterSql + " AND n.id IN (" + scopeUnionSql + ")";
		List<Object> totalBinds = new ArrayList<>();
		totalBinds.add(userId);
		if (keywordPattern != null) {
			totalBinds.add(keywordPattern);
		}
		totalBinds.add(userId);
		totalBinds.add(userId);
		totalBinds.add(userId);
		var totalRow = dsl.resultQuery(totalSql, totalBinds.toArray()).fetchOne();
		Integer totalValue = totalRow == null ? null : totalRow.get("total", Integer.class);
		long total = totalValue == null ? 0L : totalValue.longValue();

		List<Notice> data = new ArrayList<>();
		if (!ids.isEmpty()) {
			var rows = dsl.select(NOTICES.ID, NOTICES.TITLE, NOTICES.PUBLISHER_ID, USERS.DISPLAY_NAME, USERS.EMAIL,
					USERS.AVATAR, NOTICES.IS_TOP, NOTICES.STATUS, NOTICES.PUBLISH_TIME, NOTICE_READ_RECORDS.READ_AT,
					NOTICES.CREATED_AT, NOTICES.UPDATED_AT)
					.from(NOTICES)
					.leftJoin(USERS).on(NOTICES.PUBLISHER_ID.eq(USERS.ID))
					.leftJoin(NOTICE_READ_RECORDS).on(NOTICES.ID.eq(NOTICE_READ_RECORDS.NOTICE_ID)
							.and(NOTICE_READ_RECORDS.USER_ID.eq(userId)))
					.where(NOTICES.ID.in(ids))
					.orderBy(NOTICES.IS_TOP.desc(), NOTICES.PUBLISH_TIME.desc(), NOTICES.ID.desc())
					.fetch();
			for (var row : rows) {
				Notice view = toNoticeView(row, List.of(), List.of(), new NoticeStats(0, 0, null),
						row.get(NOTICE_READ_RECORDS.READ_AT));
				view.setContent(null);
				data.add(view);
			}
		}
		return new ListResult(data, p, ps, total);
	}

	/* ------------------------------------------------------------------ */
	/* 详情                                                                */
	/* ------------------------------------------------------------------ */

	private NoticeDetail toDetailView(org.jooq.Record row, List<NoticeScope> scopes, NoticeStats stats,
			OffsetDateTime myReadAt) {
		NoticeDetail view = new NoticeDetail();
		view.setId(row.get(NOTICES.ID));
		view.setTitle(row.get(NOTICES.TITLE));
		view.setContent(row.get(NOTICES.CONTENT));
		view.setPublisherId(row.get(NOTICES.PUBLISHER_ID));
		view.setPublisherName(row.get(USERS.DISPLAY_NAME));
		view.setPublisherEmail(row.get(USERS.EMAIL));
		view.setPublisherAvatar(row.get(USERS.AVATAR));
		view.setIsTop(row.get(NOTICES.IS_TOP));
		view.setStatus(NoticeDetail.StatusEnum.fromValue(row.get(NOTICES.STATUS)));
		view.setPublishTime(row.get(NOTICES.PUBLISH_TIME));
		view.setScopeCount(scopes.size());
		view.setScopes(scopes);
		view.setReaders(List.of());
		view.setReadCount(stats.readCount());
		view.setTotalCount(stats.totalCount());
		view.setReadRate(stats.readRate());
		view.setMyReadAt(myReadAt);
		view.setCreatedAt(row.get(NOTICES.CREATED_AT));
		view.setUpdatedAt(row.get(NOTICES.UPDATED_AT));
		return view;
	}

	/** 详情（可见性校验 + 范围内自动记首读；ip 由 controller 从请求取）。 */
	public NoticeDetail findVisibleDetail(String id, AuthUser user, String ipAddress) {
		var row = loadDetailRow(id);
		String status = row.get(NOTICES.STATUS);
		boolean hasSearch = isSuperAdmin(user)
				|| (userBits(user) & Permissions.SEARCH.bits()) != 0L;
		if (!hasSearch && !"published".equals(status)) {
			throw new BusinessException(403, "NOTICE_NOT_VISIBLE", "您不在该公告的发布范围内");
		}

		List<OrgViews.ScopeInput> inputs = loadScopeInputs(id);
		List<String> scopedUserIds = orgViews.resolveScopeUserIds(inputs);
		boolean inScope = scopedUserIds.contains(user.getId());

		if (!hasSearch && !inScope) {
			boolean hasNotification = dsl.fetchExists(dsl.selectFrom(NOTIFICATIONS)
					.where(NOTIFICATIONS.RECIPIENT_ID.eq(user.getId())
							.and(NOTIFICATIONS.LINK.eq("/org/notices/" + id))));
			if (!hasNotification) {
				throw new BusinessException(403, "NOTICE_NOT_VISIBLE", "您不在该公告的发布范围内");
			}
		}

		if (inScope && "published".equals(status)) {
			dsl.insertInto(NOTICE_READ_RECORDS)
					.set(NOTICE_READ_RECORDS.ID, Ids.nextId())
					.set(NOTICE_READ_RECORDS.NOTICE_ID, id)
					.set(NOTICE_READ_RECORDS.USER_ID, user.getId())
					.set(NOTICE_READ_RECORDS.READ_AT, OffsetDateTime.now())
					.set(NOTICE_READ_RECORDS.IP_ADDRESS, ipAddress == null ? "" : ipAddress)
					.onConflictDoNothing()
					.execute();
		}

		List<NoticeScope> scopes = loadScopes(id);
		NoticeStats stats = computeStats(id);
		OffsetDateTime myReadAt = dsl.select(NOTICE_READ_RECORDS.READ_AT)
				.from(NOTICE_READ_RECORDS)
				.where(NOTICE_READ_RECORDS.NOTICE_ID.eq(id).and(NOTICE_READ_RECORDS.USER_ID.eq(user.getId())))
				.limit(1)
				.fetchOne(0, OffsetDateTime.class);
		return toDetailView(row, scopes, stats, myReadAt);
	}

	/** 详情行（未删除）；不存在抛 404。可见性判定由调用方负责。 */
	private org.jooq.Record loadDetailRow(String id) {
		var row = dsl.select(NOTICES.ID, NOTICES.TITLE, NOTICES.CONTENT, NOTICES.PUBLISHER_ID, USERS.DISPLAY_NAME,
				USERS.EMAIL, USERS.AVATAR, NOTICES.IS_TOP, NOTICES.STATUS, NOTICES.PUBLISH_TIME,
				NOTICES.CREATED_AT, NOTICES.UPDATED_AT)
				.from(NOTICES)
				.leftJoin(USERS).on(NOTICES.PUBLISHER_ID.eq(USERS.ID))
				.where(NOTICES.ID.eq(id).and(NOTICES.DELETED_AT.isNull()))
				.fetchOne();
		if (row == null) {
			throw new BusinessException(404, "NOTICE_NOT_FOUND", "公告不存在");
		}
		return row;
	}

	/**
	 * 写操作后的管理视图：复用详情组装，但**不经过** findVisibleDetail 的可见性闸门。
	 *
	 * 修复「只有 EDIT 没有 SEARCH 位的角色」编辑草稿 / 撤回后公告时：写事务已提交，
	 * 返回视图却因可见性闸门 403，客户端误判失败。本视图不写阅读记录，
	 * GET 详情的可见性语义保持不变。
	 */
	private NoticeDetail findManagerDetail(String id, AuthUser user) {
		var row = loadDetailRow(id);
		List<NoticeScope> scopes = loadScopes(id);
		NoticeStats stats = computeStats(id);
		OffsetDateTime myReadAt = dsl.select(NOTICE_READ_RECORDS.READ_AT)
				.from(NOTICE_READ_RECORDS)
				.where(NOTICE_READ_RECORDS.NOTICE_ID.eq(id).and(NOTICE_READ_RECORDS.USER_ID.eq(user.getId())))
				.limit(1)
				.fetchOne(0, OffsetDateTime.class);
		return toDetailView(row, scopes, stats, myReadAt);
	}

	/* ------------------------------------------------------------------ */
	/* 创建 / 编辑 / 删除 / 撤回                                            */
	/* ------------------------------------------------------------------ */

	public NoticeDetail create(NoticeCreateRequest dto, AuthUser user) {
		if (dto.getScopeTargets() == null || dto.getScopeTargets().isEmpty()) {
			throw BusinessException.validation();
		}
		List<OrgViews.ScopeInput> inputs = toScopeInputs(dto.getScopeTargets());
		orgViews.assertScopeTargets(inputs);

		OffsetDateTime publishTime = dto.getPublishTime() != null ? dto.getPublishTime() : OffsetDateTime.now();
		boolean isScheduled = publishTime.toInstant().toEpochMilli() > System.currentTimeMillis();
		String status = isScheduled ? "draft" : "published";
		String title = dto.getTitle();
		String content = dto.getContent();
		boolean isTop = Boolean.TRUE.equals(dto.getIsTop());
		OffsetDateTime now = OffsetDateTime.now();
		String noticeId = Ids.nextId();

		dsl.transaction(config -> {
			var ctx = config.dsl();
			ctx.insertInto(NOTICES)
					.set(NOTICES.ID, noticeId)
					.set(NOTICES.TITLE, title)
					.set(NOTICES.CONTENT, content)
					.set(NOTICES.PUBLISHER_ID, user.getId())
					.set(NOTICES.IS_TOP, isTop)
					.set(NOTICES.STATUS, status)
					.set(NOTICES.PUBLISH_TIME, publishTime)
					.set(NOTICES.CREATED_AT, now)
					.set(NOTICES.UPDATED_AT, now)
					.execute();
			for (OrgViews.ScopeInput s : inputs) {
				ctx.insertInto(NOTICE_SCOPES)
						.set(NOTICE_SCOPES.ID, Ids.nextId())
						.set(NOTICE_SCOPES.NOTICE_ID, noticeId)
						.set(NOTICE_SCOPES.SCOPE_TYPE, s.scopeType())
						.set(NOTICE_SCOPES.TARGET_ID, s.targetId())
						.set(NOTICE_SCOPES.CREATED_AT, now)
						.execute();
			}
			if ("published".equals(status)) {
				notifyScopePublish(ctx, noticeId, title, content);
			}
		});

		writeLog("notice.create", user.getId(), mapOf("id", noticeId, "title", title, "status", status));

		List<NoticeScope> scopes = loadScopes(noticeId);
		NoticeStats stats = computeStats(noticeId);
		NoticeDetail detail = new NoticeDetail();
		detail.setId(noticeId);
		detail.setTitle(title);
		detail.setContent(content);
		detail.setPublisherId(user.getId());
		detail.setPublisherName(user.getDisplayName());
		detail.setPublisherEmail(user.getEmail());
		detail.setPublisherAvatar(user.getAvatar());
		detail.setIsTop(isTop);
		detail.setStatus(NoticeDetail.StatusEnum.fromValue(status));
		detail.setPublishTime(publishTime);
		detail.setScopeCount(scopes.size());
		detail.setScopes(scopes);
		detail.setReaders(List.of());
		detail.setReadCount(stats.readCount());
		detail.setTotalCount(stats.totalCount());
		detail.setReadRate(stats.readRate());
		detail.setMyReadAt(null);
		detail.setCreatedAt(now);
		detail.setUpdatedAt(now);
		return detail;
	}

	public NoticeDetail update(String id, NoticeUpdateRequest dto, AuthUser user, JsonNode body) {
		var existing = dsl.selectFrom(NOTICES)
				.where(NOTICES.ID.eq(id).and(NOTICES.DELETED_AT.isNull()))
				.fetchOne();
		if (existing == null) {
			throw new BusinessException(404, "NOTICE_NOT_FOUND", "公告不存在");
		}
		assertNoticeOperator(existing, user);
		if ("withdrawn".equals(existing.getStatus())) {
			throw new BusinessException(409, "NOTICE_NOT_PUBLISHED", "已撤回的公告不可编辑");
		}

		boolean hasScopeTargets = RequestBodies.has(body, "scopeTargets");
		if (hasScopeTargets) {
			if (dto.getScopeTargets() == null) {
				throw BusinessException.validation();
			}
			orgViews.assertScopeTargets(toScopeInputs(dto.getScopeTargets()));
		}

		String title = dto.getTitle() != null ? dto.getTitle() : existing.getTitle();
		String content = dto.getContent() != null ? dto.getContent() : existing.getContent();
		Boolean isTop = dto.getIsTop() != null ? dto.getIsTop() : existing.getIsTop();
		OffsetDateTime publishTime = dto.getPublishTime() != null ? dto.getPublishTime() : existing.getPublishTime();
		OffsetDateTime now = OffsetDateTime.now();

		dsl.transaction(config -> {
			var ctx = config.dsl();
			ctx.update(NOTICES)
					.set(NOTICES.TITLE, title)
					.set(NOTICES.CONTENT, content)
					.set(NOTICES.IS_TOP, isTop)
					.set(NOTICES.PUBLISH_TIME, publishTime)
					.set(NOTICES.UPDATED_AT, now)
					.where(NOTICES.ID.eq(id))
					.execute();
			if (hasScopeTargets) {
				ctx.deleteFrom(NOTICE_SCOPES).where(NOTICE_SCOPES.NOTICE_ID.eq(id)).execute();
				for (OrgViews.ScopeInput s : toScopeInputs(dto.getScopeTargets())) {
					ctx.insertInto(NOTICE_SCOPES)
							.set(NOTICE_SCOPES.ID, Ids.nextId())
							.set(NOTICE_SCOPES.NOTICE_ID, id)
							.set(NOTICE_SCOPES.SCOPE_TYPE, s.scopeType())
							.set(NOTICE_SCOPES.TARGET_ID, s.targetId())
							.set(NOTICE_SCOPES.CREATED_AT, now)
							.execute();
				}
			}
		});

		writeLog("notice.update", user.getId(), mapOf("id", id));
		// 写后返回管理视图：事务已提交，不能因「只有 EDIT 没有 SEARCH」的可见性闸门
		// 再抛 403（否则数据已改、客户端看到失败）
		return findManagerDetail(id, user);
	}

	public Void remove(String id, AuthUser user) {
		var existing = dsl.selectFrom(NOTICES)
				.where(NOTICES.ID.eq(id).and(NOTICES.DELETED_AT.isNull()))
				.fetchOne();
		if (existing == null) {
			throw new BusinessException(404, "NOTICE_NOT_FOUND", "公告不存在");
		}
		assertNoticeOperator(existing, user);

		OffsetDateTime now = OffsetDateTime.now();
		dsl.transaction(config -> {
			var ctx = config.dsl();
			ctx.update(NOTICES)
					.set(NOTICES.DELETED_AT, now)
					.set(NOTICES.UPDATED_AT, now)
					.where(NOTICES.ID.eq(id))
					.execute();
			ctx.deleteFrom(NOTICE_SCOPES).where(NOTICE_SCOPES.NOTICE_ID.eq(id)).execute();
			ctx.deleteFrom(NOTICE_REMIND_LOGS).where(NOTICE_REMIND_LOGS.NOTICE_ID.eq(id)).execute();
			ctx.deleteFrom(NOTIFICATIONS).where(NOTIFICATIONS.LINK.eq("/org/notices/" + id)).execute();
		});
		writeLog("notice.delete", user.getId(), mapOf("id", id, "title", existing.getTitle()));
		return null;
	}

	public NoticeDetail withdraw(String id, AuthUser user) {
		var existing = dsl.selectFrom(NOTICES)
				.where(NOTICES.ID.eq(id).and(NOTICES.DELETED_AT.isNull()))
				.fetchOne();
		if (existing == null) {
			throw new BusinessException(404, "NOTICE_NOT_FOUND", "公告不存在");
		}
		assertNoticeOperator(existing, user);
		if (!"published".equals(existing.getStatus())) {
			throw new BusinessException(409, "NOTICE_NOT_PUBLISHED", "仅已发布的公告可撤回");
		}
		OffsetDateTime now = OffsetDateTime.now();
		dsl.transaction(config -> {
			var ctx = config.dsl();
			ctx.update(NOTICES)
					.set(NOTICES.STATUS, "withdrawn")
					.set(NOTICES.UPDATED_AT, now)
					.where(NOTICES.ID.eq(id))
					.execute();
			ctx.deleteFrom(NOTIFICATIONS).where(NOTIFICATIONS.LINK.eq("/org/notices/" + id)).execute();
		});
		writeLog("notice.withdraw", user.getId(), mapOf("id", id, "title", existing.getTitle()));
		// 同上：已撤回公告对无 SEARCH 位的操作者不可见，但写操作本身必须回 200
		return findManagerDetail(id, user);
	}

	/* ------------------------------------------------------------------ */
	/* 已读名单 / 催办 / 定时发布                                           */
	/* ------------------------------------------------------------------ */

	private List<String> resolveScopeIds(String noticeId) {
		return orgViews.resolveScopeUserIds(loadScopeInputs(noticeId));
	}

	private List<NoticeReadStatEntry> loadReadStatEntries(String noticeId, List<String> scopeUserIds, String status) {
		Map<String, OffsetDateTime> readMap = new HashMap<>();
		dsl.select(NOTICE_READ_RECORDS.USER_ID, NOTICE_READ_RECORDS.READ_AT)
				.from(NOTICE_READ_RECORDS)
				.where(NOTICE_READ_RECORDS.NOTICE_ID.eq(noticeId))
				.fetch()
				.forEach(r -> readMap.put(r.value1(), r.value2()));

		Map<String, String> mainPostMap = new HashMap<>();
		dsl.select(USER_POSTS.USER_ID, POSTS.NAME)
				.from(USER_POSTS)
				.join(POSTS).on(USER_POSTS.POST_ID.eq(POSTS.ID).and(POSTS.DELETED_AT.isNull()))
				.where(USER_POSTS.USER_ID.in(scopeUserIds).and(USER_POSTS.IS_MAIN.eq(Boolean.TRUE)))
				.fetch()
				.forEach(r -> mainPostMap.put(r.value1(), r.value2()));

		Map<String, String> deptPathMap = orgViews.buildDeptPathMap();

		List<NoticeReadStatEntry> entries = new ArrayList<>();
		if (!scopeUserIds.isEmpty()) {
			var userRows = dsl.select(USERS.ID, USERS.USERNAME, USERS.DISPLAY_NAME, USERS.AVATAR,
					USERS.EMPLOYMENT_STATUS, USERS.DEPT_ID)
					.from(USERS)
					.where(USERS.ID.in(scopeUserIds))
					.fetch();
			for (var row : userRows) {
				OffsetDateTime readAt = readMap.get(row.get(USERS.ID));
				boolean isRead = readAt != null;
				if ("read".equals(status) && !isRead) {
					continue;
				}
				if ("unread".equals(status) && isRead) {
					continue;
				}
				if ("unread".equals(status) && "resigned".equals(row.get(USERS.EMPLOYMENT_STATUS))) {
					continue;
				}
				NoticeReadStatEntry entry = new NoticeReadStatEntry();
				entry.setUserId(row.get(USERS.ID));
				entry.setDisplayName(row.get(USERS.DISPLAY_NAME));
				entry.setUsername(row.get(USERS.USERNAME));
				entry.setAvatar(row.get(USERS.AVATAR));
				String deptId = row.get(USERS.DEPT_ID);
				entry.setDeptPath(deptId != null ? deptPathMap.get(deptId) : null);
				entry.setMainPostName(mainPostMap.get(row.get(USERS.ID)));
				entry.setEmploymentStatus(
						"resigned".equals(OrgViews.normalizeEmploymentStatus(row.get(USERS.EMPLOYMENT_STATUS)))
								? NoticeReadStatEntry.EmploymentStatusEnum.RESIGNED
								: NoticeReadStatEntry.EmploymentStatusEnum.EMPLOYED);
				entry.setReadAt(readAt);
				entries.add(entry);
			}
		}
		if ("read".equals(status)) {
			entries.sort((a, b) -> Long.compare(
					b.getReadAt() == null ? 0 : b.getReadAt().toInstant().toEpochMilli(),
					a.getReadAt() == null ? 0 : a.getReadAt().toInstant().toEpochMilli()));
		} else {
			Collator collator = Collator.getInstance(Locale.SIMPLIFIED_CHINESE);
			entries.sort((a, b) -> collator.compare(a.getDisplayName(), b.getDisplayName()));
		}
		return entries;
	}

	public record ReadStatsResult(List<NoticeReadStatEntry> data, int page, int pageSize, long total) {
	}

	public ReadStatsResult findReadStats(String id, String status, Integer page, Integer pageSize) {
		int p = page == null || page < 1 ? 1 : page;
		int ps = pageSize == null ? 10 : pageSize;
		assertPageSize(pageSize);
		if (status == null || !List.of("read", "unread").contains(status)) {
			throw BusinessException.validation();
		}
		var notice = dsl.selectFrom(NOTICES)
				.where(NOTICES.ID.eq(id).and(NOTICES.DELETED_AT.isNull()))
				.fetchOne();
		if (notice == null) {
			throw new BusinessException(404, "NOTICE_NOT_FOUND", "公告不存在");
		}
		List<String> scopeUserIds = resolveScopeIds(id);
		if (scopeUserIds.isEmpty()) {
			return new ReadStatsResult(List.of(), p, ps, 0);
		}
		List<NoticeReadStatEntry> entries = loadReadStatEntries(id, scopeUserIds, status);
		int total = entries.size();
		int from = Math.min((p - 1) * ps, total);
		int to = Math.min(from + ps, total);
		return new ReadStatsResult(new ArrayList<>(entries.subList(from, to)), p, ps, total);
	}

	public record RemindResult(int remindedCount) {
	}

	public RemindResult remind(String id, AuthUser user) {
		var notice = dsl.selectFrom(NOTICES)
				.where(NOTICES.ID.eq(id).and(NOTICES.DELETED_AT.isNull()))
				.fetchOne();
		if (notice == null) {
			throw new BusinessException(404, "NOTICE_NOT_FOUND", "公告不存在");
		}
		assertNoticeOperator(notice, user);
		if (!"published".equals(notice.getStatus())) {
			throw new BusinessException(409, "NOTICE_NOT_PUBLISHED", "仅已发布的公告可催办");
		}

		long recent = dsl.select(DSL.count())
				.from(NOTICE_REMIND_LOGS)
				.where(NOTICE_REMIND_LOGS.NOTICE_ID.eq(id)
						.and(DSL.condition("{0} > now() - interval '" + REMIND_WINDOW_HOURS + " hours'",
								NOTICE_REMIND_LOGS.REMINDED_AT)))
				.fetchOne(0, long.class);
		if (recent > 0) {
			throw new BusinessException(409, "NOTICE_REMIND_TOO_FREQUENT", "24 小时内已催办过，请稍后再试");
		}

		List<NoticeReadStatEntry> unread = loadReadStatEntries(id, resolveScopeIds(id), "unread");
		List<String> unreadUserIds = unread.stream().map(NoticeReadStatEntry::getUserId).toList();
		if (unreadUserIds.isEmpty()) {
			throw new BusinessException(409, "NOTICE_NO_UNREAD", "没有需要催办的未读人员");
		}

		String title = "您有一条未读公告：【" + notice.getTitle() + "】，请尽快查阅";
		OffsetDateTime now = OffsetDateTime.now();
		dsl.transaction(config -> {
			var ctx = config.dsl();
			for (String recipientId : unreadUserIds) {
				ctx.insertInto(NOTIFICATIONS)
						.set(NOTIFICATIONS.ID, Ids.nextId())
						.set(NOTIFICATIONS.RECIPIENT_ID, recipientId)
						.set(NOTIFICATIONS.TYPE, "notice_remind")
						.set(NOTIFICATIONS.TITLE, title)
						.set(NOTIFICATIONS.LINK, "/org/notices/" + id)
						.set(NOTIFICATIONS.CREATED_AT, now)
						.execute();
			}
			ctx.insertInto(NOTICE_REMIND_LOGS)
					.set(NOTICE_REMIND_LOGS.ID, Ids.nextId())
					.set(NOTICE_REMIND_LOGS.NOTICE_ID, id)
					.set(NOTICE_REMIND_LOGS.REMINDED_BY, user.getId())
					.set(NOTICE_REMIND_LOGS.REMINDED_AT, now)
					.execute();
		});
		writeLog("notice.remind", user.getId(), mapOf("id", id, "remindedCount", unreadUserIds.size()));
		return new RemindResult(unreadUserIds.size());
	}

	/** 定时发布扫描：draft 且 publish_time <= now → published + 通知（@Scheduled 调用）。 */
	public int publishDueNotices() {
		OffsetDateTime now = OffsetDateTime.now();
		var due = dsl.selectFrom(NOTICES)
				.where(NOTICES.DELETED_AT.isNull()
						.and(NOTICES.STATUS.eq("draft"))
						.and(NOTICES.PUBLISH_TIME.le(now)))
				.fetch();
		int published = 0;
		for (var notice : due) {
			try {
				// 条件更新 + 范围内站内信同一事务：通知写失败整条回滚，下一轮扫描重试；
				// 单条失败只记日志并继续，避免一条坏数据中断整批定时发布。
				Boolean publishedNow = dsl.transaction(config -> {
					var ctx = config.dsl();
					var updated = ctx.update(NOTICES)
							.set(NOTICES.STATUS, "published")
							.set(NOTICES.UPDATED_AT, OffsetDateTime.now())
							.where(NOTICES.ID.eq(notice.getId()).and(NOTICES.STATUS.eq("draft")))
							.returningResult(NOTICES.ID)
							.fetch();
					if (updated.isEmpty()) {
						return Boolean.FALSE;
					}
					notifyScopePublish(ctx, notice.getId(), notice.getTitle(), notice.getContent());
					return Boolean.TRUE;
				});
				if (!Boolean.TRUE.equals(publishedNow)) {
					continue;
				}
				// 日志在事务提交后写，避免日志失败影响已提交的发布结果
				writeLog("notice.auto_publish", null, mapOf("id", notice.getId(), "title", notice.getTitle()));
				published++;
			} catch (RuntimeException e) {
				log.error("[notices] 定时发布失败 id={}", notice.getId(), e);
			}
		}
		return published;
	}
}
