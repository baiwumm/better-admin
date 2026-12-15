package cc.betteradmin.org;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.jooq.CaseWhenStep;
import org.jooq.DSLContext;
import org.jooq.Field;
import org.jooq.Record11;
import org.jooq.SelectOnConditionStep;
import org.jooq.impl.DSL;
import org.jooq.impl.SQLDataType;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import cc.betteradmin.common.BusinessException;
import cc.betteradmin.common.Ids;
import cc.betteradmin.common.PgErrors;
import cc.betteradmin.common.RequestBodies;
import cc.betteradmin.common.org.OrgViews;
import cc.betteradmin.jooq.tables.Depts;
import cc.betteradmin.jooq.tables.Posts;
import cc.betteradmin.jooq.tables.Users;
import cc.betteradmin.logs.LogsWriter;
import cc.betteradmin.model.Dept;
import cc.betteradmin.model.DeptCreateRequest;
import cc.betteradmin.model.DeptSortRequest;
import cc.betteradmin.model.DeptTreeNode;
import cc.betteradmin.model.DeptUpdateRequest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 组织领域服务——与 Nest 的 modules/org/depts.service.ts 同逻辑：
 * 软删过滤全贯穿、三级删除阻断（子组织 → 岗位 → 在职人员）、拖拽排序整批
 * 落库（重复 ID / 无效 ID / 父级停用 / 批量环检测四道校验，事务内 CASE WHEN）、
 * childCount / postCount / userCount 三条 group by 聚合防 N+1。
 *
 * 契约语义口径：可空标量字段（code / parentId / leaderId）null = 显式操作
 * （清空编码 / 移动为顶级 / 清空负责人）；Nest 以 undefined 区分「不修改」，
 * 但生成模型无法区分 absent 与显式 null（OpenAPI 不表达该语义），且前端编辑
 * 弹窗全字段提交、契约用例依赖显式 null 语义，行为面一致。
 */
@Service
public class DeptsService {

	private static final Logger log = LoggerFactory.getLogger(DeptsService.class);
	private static final Depts DEPTS = Depts.DEPTS;
	private static final Posts POSTS = Posts.POSTS;
	private static final Users USERS = Users.USERS;

	private static final Set<String> SORTABLE_COLUMNS = Set.of("name", "code", "sort", "status", "createdAt", "updatedAt");

	private final DSLContext dsl;
	private final LogsWriter logsWriter;
	private final ObjectMapper objectMapper = new ObjectMapper();

	public DeptsService(DSLContext dsl, LogsWriter logsWriter) {
		this.dsl = dsl;
		this.logsWriter = logsWriter;
	}

	/** baseSelect 行结构（leaderName / leaderAvatar 为 left join 未删除 users 的摘要）。 */
	private record DeptRow(String id, String parentId, String name, String code, String leaderId,
			String leaderName, String leaderAvatar, int sort, String status,
			OffsetDateTime createdAt, OffsetDateTime updatedAt) {
	}

	private DeptRow mapRow(Record11<String, String, String, String, String, String, String, Integer, String, OffsetDateTime, OffsetDateTime> row) {
		return new DeptRow(row.get(DEPTS.ID), row.get(DEPTS.PARENT_ID), row.get(DEPTS.NAME), row.get(DEPTS.CODE),
				row.get(DEPTS.LEADER_ID), row.get(USERS.DISPLAY_NAME), row.get(USERS.AVATAR),
				row.get(DEPTS.SORT), row.get(DEPTS.STATUS), row.get(DEPTS.CREATED_AT), row.get(DEPTS.UPDATED_AT));
	}

	/** 仅查询未软删组织的共用基础行（含负责人姓名 + 头像联查）。 */
	private SelectOnConditionStep<Record11<String, String, String, String, String, String, String, Integer, String, OffsetDateTime, OffsetDateTime>> baseSelect() {
		return dsl.select(DEPTS.ID, DEPTS.PARENT_ID, DEPTS.NAME, DEPTS.CODE, DEPTS.LEADER_ID,
				USERS.DISPLAY_NAME, USERS.AVATAR, DEPTS.SORT, DEPTS.STATUS, DEPTS.CREATED_AT, DEPTS.UPDATED_AT)
				.from(DEPTS)
				.leftJoin(USERS).on(DEPTS.LEADER_ID.eq(USERS.ID).and(USERS.DELETED_AT.isNull()));
	}

	private Dept toView(DeptRow row, Integer childCount, Integer postCount, Integer userCount) {
		Dept view = new Dept();
		view.setId(row.id());
		view.setParentId(row.parentId());
		view.setName(row.name());
		view.setCode(row.code());
		view.setLeaderId(row.leaderId());
		view.setLeaderName(row.leaderName());
		view.setLeaderAvatar(row.leaderAvatar());
		view.setSort(row.sort());
		view.setStatus(Dept.StatusEnum.fromValue(row.status()));
		view.setChildCount(childCount == null ? 0 : childCount);
		view.setPostCount(postCount == null ? 0 : postCount);
		view.setUserCount(userCount == null ? 0 : userCount);
		view.setCreatedAt(row.createdAt());
		view.setUpdatedAt(row.updatedAt());
		return view;
	}

	/**
	 * 批量统计 childCount / postCount / userCount，返回 Map<deptId, counts>。
	 * 三条 group by 聚合，避免逐行 N+1（未删子组织 / 未删岗位 / 在职人员）。
	 */
	private Map<String, int[]> loadCounts(List<String> ids) {
		Map<String, int[]> map = new HashMap<>();
		if (ids.isEmpty()) {
			return map;
		}
		for (String id : ids) {
			map.put(id, new int[3]);
		}
		var childRows = dsl.select(DEPTS.PARENT_ID, DSL.count())
				.from(DEPTS)
				.where(DEPTS.DELETED_AT.isNull().and(DEPTS.PARENT_ID.in(ids)))
				.groupBy(DEPTS.PARENT_ID)
				.fetch();
		var postRows = dsl.select(POSTS.DEPT_ID, DSL.count())
				.from(POSTS)
				.where(POSTS.DELETED_AT.isNull().and(POSTS.DEPT_ID.in(ids)))
				.groupBy(POSTS.DEPT_ID)
				.fetch();
		var userRows = dsl.select(USERS.DEPT_ID, DSL.count())
				.from(USERS)
				.where(OrgViews.employedUserFilter(USERS).and(USERS.DEPT_ID.in(ids)))
				.groupBy(USERS.DEPT_ID)
				.fetch();
		for (var r : childRows) {
			int[] c = r.value1() == null ? null : map.get(r.value1());
			if (c != null) {
				c[0] = r.value2().intValue();
			}
		}
		for (var r : postRows) {
			int[] c = r.value1() == null ? null : map.get(r.value1());
			if (c != null) {
				c[1] = r.value2().intValue();
			}
		}
		for (var r : userRows) {
			int[] c = r.value1() == null ? null : map.get(r.value1());
			if (c != null) {
				c[2] = r.value2().intValue();
			}
		}
		return map;
	}

	/** 校验父级组织：存在、未删除且启用（顶级 null 直接通过）。 */
	private void assertValidParent(String parentId) {
		if (parentId == null) {
			return;
		}
		var row = dsl.select(DEPTS.STATUS)
				.from(DEPTS)
				.where(DEPTS.ID.eq(parentId).and(DEPTS.DELETED_AT.isNull()))
				.fetchOne();
		if (row == null || !"enabled".equals(row.value1())) {
			throw new BusinessException(400, "DEPT_PARENT_INVALID", "上级组织不存在或已停用");
		}
	}

	/** 校验负责人用户存在且未删除。 */
	private void assertValidLeader(String leaderId) {
		if (leaderId == null) {
			return;
		}
		var exists = dsl.fetchExists(dsl.selectOne()
				.from(USERS)
				.where(USERS.ID.eq(leaderId).and(USERS.DELETED_AT.isNull())));
		if (!exists) {
			throw new BusinessException(400, "USER_NOT_FOUND", "负责人不存在");
		}
	}

	/**
	 * 防环校验：目标父级不得为自身或自身的后代组织。
	 * 从新 parentId 沿 parent 链向上走，回到自身即成环。
	 */
	private void assertNotSelfDescendant(String id, String parentId) {
		if (parentId == null) {
			return;
		}
		if (parentId.equals(id)) {
			throw new BusinessException(400, "DEPT_PARENT_INVALID", "上级组织不合法（不可移动到自身或自身下级组织下）");
		}
		var rows = dsl.select(DEPTS.ID, DEPTS.PARENT_ID)
				.from(DEPTS)
				.where(DEPTS.DELETED_AT.isNull())
				.fetch();
		Map<String, String> parentMap = new HashMap<>();
		for (var r : rows) {
			parentMap.put(r.value1(), r.value2());
		}
		String cursor = parentId;
		Set<String> seen = new HashSet<>();
		while (cursor != null && !seen.contains(cursor)) {
			if (cursor.equals(id)) {
				throw new BusinessException(400, "DEPT_PARENT_INVALID", "上级组织不合法（不可移动到自身或自身下级组织下）");
			}
			seen.add(cursor);
			cursor = parentMap.get(cursor);
		}
	}

	/** 组织树（全量，未删除，含停用组织；同级按 sort 降序、createdAt 降序稳定排序）。 */
	public List<DeptTreeNode> findTree() {
		var rows = baseSelect()
				.where(DEPTS.DELETED_AT.isNull())
				.orderBy(DEPTS.SORT.desc(), DEPTS.CREATED_AT.desc(), DEPTS.ID.desc())
				.fetch()
				.map(this::mapRow);

		Map<String, List<DeptRow>> childrenMap = new HashMap<>();
		List<DeptRow> roots = new ArrayList<>();
		for (DeptRow row : rows) {
			if (row.parentId() == null) {
				roots.add(row);
			} else {
				childrenMap.computeIfAbsent(row.parentId(), k -> new ArrayList<>()).add(row);
			}
		}
		return buildNodes(roots, childrenMap);
	}

	private List<DeptTreeNode> buildNodes(List<DeptRow> rows, Map<String, List<DeptRow>> childrenMap) {
		List<DeptTreeNode> nodes = new ArrayList<>();
		for (DeptRow row : rows) {
			DeptTreeNode node = new DeptTreeNode();
			node.setId(row.id());
			node.setParentId(row.parentId());
			node.setName(row.name());
			node.setCode(row.code());
			node.setLeaderId(row.leaderId());
			node.setLeaderName(row.leaderName());
			node.setLeaderAvatar(row.leaderAvatar());
			node.setSort(row.sort());
			node.setStatus(DeptTreeNode.StatusEnum.fromValue(row.status()));
			node.setChildren(buildNodes(childrenMap.getOrDefault(row.id(), List.of()), childrenMap));
			nodes.add(node);
		}
		return nodes;
	}

	public record DeptsListResult(List<Dept> data, int page, int pageSize, long total) {
	}

	public DeptsListResult findAll(Integer page, Integer pageSize, String parentId, String keyword, String status,
			String sort, String order) {
		int p = page == null || page < 1 ? 1 : page;
		assertPageSize(pageSize);
		int ps = pageSize == null ? 10 : pageSize;

		org.jooq.Condition where = DEPTS.DELETED_AT.isNull();
		if (parentId != null) {
			where = where.and(DEPTS.PARENT_ID.eq(parentId));
		}
		if (status != null) {
			where = where.and(DEPTS.STATUS.eq(status));
		}
		String normalizedKeyword = keyword == null ? null : keyword.trim();
		if (normalizedKeyword != null && !normalizedKeyword.isEmpty()) {
			String pattern = "%" + normalizedKeyword + "%";
			where = where.and(DSL.condition("{0} ILIKE {1} OR {2} ILIKE {3}",
					DEPTS.NAME, DSL.val(pattern), DEPTS.CODE, DSL.val(pattern)));
		}

		long total = dsl.select(DSL.count())
				.from(DEPTS)
				.where(where)
				.fetchOne(0, long.class);

		// 排序白名单避免注入；默认同级排序号降序（数字越大越靠前）；
		// 次级 createdAt 降序 + id 兜底，主列即 createdAt 时不重复加
		String sortCol = sort != null && SORTABLE_COLUMNS.contains(sort) ? sort : "sort";
		boolean asc = "asc".equals(order);
		Field<?> primary = switch (sortCol) {
			case "name" -> DEPTS.NAME;
			case "code" -> DEPTS.CODE;
			case "sort" -> DEPTS.SORT;
			case "status" -> DEPTS.STATUS;
			case "createdAt" -> DEPTS.CREATED_AT;
			default -> DEPTS.UPDATED_AT;
		};
		List<org.jooq.OrderField<?>> orderBy = new ArrayList<>();
		orderBy.add(asc ? primary.asc() : primary.desc());
		if (!"createdAt".equals(sortCol)) {
			orderBy.add(DEPTS.CREATED_AT.desc());
		}
		orderBy.add(DEPTS.ID.desc());

		List<DeptRow> rows = baseSelect()
				.where(where)
				.orderBy(orderBy)
				.limit(ps)
				.offset((long) (p - 1) * ps)
				.fetch()
				.map(this::mapRow);

		Map<String, int[]> countsMap = loadCounts(rows.stream().map(DeptRow::id).toList());
		List<Dept> data = rows.stream()
				.map(r -> {
					int[] c = countsMap.getOrDefault(r.id(), new int[3]);
					return toView(r, c[0], c[1], c[2]);
				})
				.toList();
		return new DeptsListResult(data, p, ps, total);
	}

	public Dept findOne(String id) {
		DeptRow row = baseSelect()
				.where(DEPTS.ID.eq(id).and(DEPTS.DELETED_AT.isNull()))
				.fetchOne(this::mapRow);
		if (row == null) {
			throw new BusinessException(404, "DEPT_NOT_FOUND", "组织不存在");
		}
		int[] c = loadCounts(List.of(id)).getOrDefault(id, new int[3]);
		return toView(row, c[0], c[1], c[2]);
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
		BusinessException mapped = PgErrors.translateDeptWrite(err);
		return mapped;
	}

	@Transactional
	public Dept create(DeptCreateRequest dto, String operatorId) {
		assertName(dto.getName());
		assertValidParent(dto.getParentId());
		assertValidLeader(dto.getLeaderId());

		String id = Ids.nextId();
		try {
			dsl.insertInto(DEPTS)
					.set(DEPTS.ID, id)
					.set(DEPTS.NAME, dto.getName())
					.set(DEPTS.CODE, dto.getCode())
					.set(DEPTS.PARENT_ID, dto.getParentId())
					.set(DEPTS.LEADER_ID, dto.getLeaderId())
					.set(DEPTS.SORT, dto.getSort() == null ? 0 : dto.getSort())
					.set(DEPTS.STATUS, dto.getStatus() == null ? "enabled" : dto.getStatus().getValue())
					.set(DEPTS.CREATED_AT, OffsetDateTime.now())
					.set(DEPTS.UPDATED_AT, OffsetDateTime.now())
					.execute();
		} catch (DataAccessException err) {
			BusinessException mapped = translateUnique(err);
			if (mapped != null) {
				throw mapped;
			}
			throw err;
		}

		// Map.of 不允许 null 值，detail 里 parentId / status 可能缺失，统一走可空 HashMap
		Map<String, Object> detail = new HashMap<>();
		detail.put("id", id);
		detail.put("name", dto.getName());
		detail.put("parentId", dto.getParentId());
		writeLog("dept.create", operatorId, toJson(detail));
		return findOne(id);
	}

	@Transactional
	public Dept update(String id, DeptUpdateRequest dto, String operatorId) {
		if (dto.getName() != null) {
			assertName(dto.getName());
		}
		var existing = dsl.selectFrom(DEPTS)
				.where(DEPTS.ID.eq(id).and(DEPTS.DELETED_AT.isNull()))
				.fetchOne();
		if (existing == null) {
			throw new BusinessException(404, "DEPT_NOT_FOUND", "组织不存在");
		}

		JsonNode body = RequestBodies.currentJson();
		boolean hasCode = RequestBodies.has(body, "code");
		boolean hasParentId = RequestBodies.has(body, "parentId");
		boolean hasLeaderId = RequestBodies.has(body, "leaderId");
		// 未传保持原值；显式 null 清空 / 移顶 / 清空负责人；变更校验只在传了且与现值不同时做
		String newCode = hasCode ? dto.getCode() : existing.getCode();
		String newParentId = hasParentId ? dto.getParentId() : existing.getParentId();
		if (hasParentId && !java.util.Objects.equals(newParentId, existing.getParentId())) {
			assertNotSelfDescendant(id, newParentId);
			assertValidParent(newParentId);
		}
		String newLeaderId = hasLeaderId ? dto.getLeaderId() : existing.getLeaderId();
		if (hasLeaderId && !java.util.Objects.equals(newLeaderId, existing.getLeaderId())) {
			assertValidLeader(newLeaderId);
		}

		try {
			dsl.update(DEPTS)
					.set(DEPTS.NAME, dto.getName() == null ? existing.getName() : dto.getName())
					.set(DEPTS.CODE, newCode)
					.set(DEPTS.PARENT_ID, newParentId)
					.set(DEPTS.LEADER_ID, newLeaderId)
					.set(DEPTS.SORT, dto.getSort() == null ? existing.getSort() : dto.getSort())
					.set(DEPTS.STATUS, dto.getStatus() == null ? existing.getStatus() : dto.getStatus().getValue())
					.set(DEPTS.UPDATED_AT, OffsetDateTime.now())
					.where(DEPTS.ID.eq(id))
					.execute();
		} catch (DataAccessException err) {
			BusinessException mapped = translateUnique(err);
			if (mapped != null) {
				throw mapped;
			}
			throw err;
		}

		var after = dsl.select(DEPTS.PARENT_ID, DEPTS.STATUS).from(DEPTS).where(DEPTS.ID.eq(id)).fetchOne();
		Map<String, Object> updateDetail = new HashMap<>();
		updateDetail.put("id", id);
		updateDetail.put("parentId", after.value1());
		updateDetail.put("status", after.value2());
		writeLog("dept.update", operatorId, toJson(updateDetail));
		return findOne(id);
	}

	/**
	 * 删除组织（软删）。三级删除校验按序阻断（契约 v1.6.0）：
	 * 1. 存在下级组织 → DEPT_HAS_CHILDREN
	 * 2. 存在岗位 → DEPT_HAS_POSTS
	 * 3. 存在在职人员 → DEPT_HAS_ACTIVE_USERS
	 */
	@Transactional
	public void remove(String id, String operatorId) {
		var existing = dsl.select(DEPTS.NAME)
				.from(DEPTS)
				.where(DEPTS.ID.eq(id).and(DEPTS.DELETED_AT.isNull()))
				.fetchOne();
		if (existing == null) {
			throw new BusinessException(404, "DEPT_NOT_FOUND", "组织不存在");
		}

		long children = dsl.select(DSL.count())
				.from(DEPTS)
				.where(DEPTS.DELETED_AT.isNull().and(DEPTS.PARENT_ID.eq(id)))
				.fetchOne(0, long.class);
		if (children > 0) {
			throw new BusinessException(409, "DEPT_HAS_CHILDREN", "该组织下存在下级组织，请先删除下级组织");
		}

		long postCount = dsl.select(DSL.count())
				.from(POSTS)
				.where(POSTS.DELETED_AT.isNull().and(POSTS.DEPT_ID.eq(id)))
				.fetchOne(0, long.class);
		if (postCount > 0) {
			throw new BusinessException(409, "DEPT_HAS_POSTS", "该组织下存在岗位，请先移除该组织下的岗位");
		}

		long userCount = dsl.select(DSL.count())
				.from(USERS)
				.where(OrgViews.employedUserFilter(USERS).and(USERS.DEPT_ID.eq(id)))
				.fetchOne(0, long.class);
		if (userCount > 0) {
			throw new BusinessException(409, "DEPT_HAS_ACTIVE_USERS", "该组织下存在在职人员，请先调岗或离职处理");
		}

		OffsetDateTime now = OffsetDateTime.now();
		dsl.update(DEPTS)
				.set(DEPTS.DELETED_AT, now)
				.set(DEPTS.UPDATED_AT, now)
				.where(DEPTS.ID.eq(id))
				.execute();
		writeLog("dept.delete", operatorId, toJson(Map.of("id", id, "name", existing.value1())));
	}

	/**
	 * 拖拽排序（同级调序 / 跨级移动）。事务内整批落库：
	 * 任一 id 无效整体拒绝（INVALID_OPERATION）；批量内父子关系按
	 * 「应用全部变更后」的最终状态做环检测，防止 A→B、B→A 的组合环。
	 */
	@Transactional
	public void sort(DeptSortRequest dto, String operatorId) {
		List<String> ids = dto.getItems().stream().map(i -> i.getId()).toList();
		if (new HashSet<>(ids).size() != ids.size()) {
			throw new BusinessException(400, "INVALID_OPERATION", "排序项中存在重复的组织 ID");
		}
		var rows = dsl.select(DEPTS.ID)
				.from(DEPTS)
				.where(DEPTS.DELETED_AT.isNull().and(DEPTS.ID.in(ids)))
				.fetch();
		Set<String> existingIds = new HashSet<>();
		for (var r : rows) {
			existingIds.add(r.value1());
		}
		boolean hasInvalid = ids.stream().anyMatch(i -> !existingIds.contains(i));
		if (hasInvalid) {
			throw new BusinessException(400, "INVALID_OPERATION", "部分组织 ID 无效");
		}

		// 批量内父级有效性：非 null 的目标父级须存在且未删除（停用组织不可作为新父级）
		List<String> parentTargets = dto.getItems().stream()
				.map(i -> i.getParentId())
				.filter(pid -> pid != null)
				.toList();
		if (!parentTargets.isEmpty()) {
			var validRows = dsl.select(DEPTS.ID, DEPTS.STATUS)
					.from(DEPTS)
					.where(DEPTS.DELETED_AT.isNull().and(DEPTS.ID.in(parentTargets)))
					.fetch();
			Map<String, String> validMap = new HashMap<>();
			for (var r : validRows) {
				validMap.put(r.value1(), r.value2());
			}
			for (String target : parentTargets) {
				if (!"enabled".equals(validMap.get(target))) {
					throw new BusinessException(400, "DEPT_PARENT_INVALID", "目标上级组织不合法");
				}
			}
		}

		// 环检测：以现有全局父子关系为底，应用本批 parentId 变更后逐节点走链
		Map<String, String> finalParentMap = new HashMap<>();
		for (var r : dsl.select(DEPTS.ID, DEPTS.PARENT_ID).from(DEPTS).where(DEPTS.DELETED_AT.isNull()).fetch()) {
			finalParentMap.put(r.value1(), r.value2());
		}
		for (var item : dto.getItems()) {
			finalParentMap.put(item.getId(), item.getParentId());
		}
		for (var item : dto.getItems()) {
			String cursor = item.getParentId();
			Set<String> seen = new HashSet<>();
			while (cursor != null && !seen.contains(cursor)) {
				if (cursor.equals(item.getId())) {
					throw new BusinessException(400, "DEPT_PARENT_INVALID", "目标上级组织不合法（批量移动形成循环层级）");
				}
				seen.add(cursor);
				cursor = finalParentMap.get(cursor);
			}
		}

		// CASE WHEN 整批更新 parentId + sort（castNull 保证显式 NULL 不被 jOOQ 丢列）；
		// items 契约 minItems: 1，首个 when 建立 CaseWhenStep 链
		var items = dto.getItems();
		String firstParentId = items.get(0).getParentId();
		CaseWhenStep<String, String> parentIdCase = DSL.case_(DEPTS.ID)
				.when(items.get(0).getId(), firstParentId == null ? DSL.castNull(SQLDataType.VARCHAR) : DSL.val(firstParentId));
		CaseWhenStep<String, Integer> sortCase = DSL.case_(DEPTS.ID)
				.when(items.get(0).getId(), DSL.val(items.get(0).getSort() == null ? 0 : items.get(0).getSort()));
		for (int i = 1; i < items.size(); i++) {
			var item = items.get(i);
			String pid = item.getParentId();
			parentIdCase = parentIdCase.when(item.getId(), pid == null ? DSL.castNull(SQLDataType.VARCHAR) : DSL.val(pid));
			sortCase = sortCase.when(item.getId(), DSL.val(item.getSort() == null ? 0 : item.getSort()));
		}
		dsl.update(DEPTS)
				.set(DEPTS.PARENT_ID, parentIdCase.else_(DEPTS.PARENT_ID))
				.set(DEPTS.SORT, sortCase.else_(DEPTS.SORT))
				.set(DEPTS.UPDATED_AT, OffsetDateTime.now())
				.where(DEPTS.ID.in(ids))
				.execute();
		writeLog("dept.sort", operatorId, toJson(Map.of("items", dto.getItems())));
	}

	private void writeLog(String action, String operatorId, String detailJson) {
		try {
			logsWriter.recordOperationLog(action, operatorId, detailJson);
		} catch (Exception err) {
			log.error("[depts] 写入日志失败:", err);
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
