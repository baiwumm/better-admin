package cc.betteradmin.menus;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.jooq.DSLContext;
import org.springframework.dao.DataAccessException;
import org.jooq.impl.DSL;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import cc.betteradmin.model.AuthUser;
import cc.betteradmin.common.BusinessException;
import cc.betteradmin.common.Ids;
import cc.betteradmin.common.PgErrors;
import cc.betteradmin.common.Permissions;
import cc.betteradmin.common.RequestBodies;
import cc.betteradmin.jooq.tables.Menus;
import cc.betteradmin.jooq.tables.RoleMenus;
import cc.betteradmin.jooq.tables.Roles;
import cc.betteradmin.jooq.tables.UserRoles;
import cc.betteradmin.logs.LogsWriter;
import cc.betteradmin.model.MenuNode;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 菜单领域服务——与 Nest 的 modules/menus/menus.service.ts 同逻辑：
 * 树组装（sort 升序 + createdAt/id 兜底，稳定排序保持行序）、可见性由角色关联决定
 * （直接授权 + 祖先链回溯；super_admin 全量免过滤）、userPermissions 恒下发（含 null）、
 * to 校验（/ 或 https:// 开头 + 全局唯一）、防环（父级不得为自身或后代）、
 * 删除前行锁 + 有子 409。
 */
@Service
public class MenusService {

	private static final Logger log = LoggerFactory.getLogger(MenusService.class);
	private static final Menus MENUS = Menus.MENUS;
	private static final RoleMenus ROLE_MENUS = RoleMenus.ROLE_MENUS;
	private static final UserRoles USER_ROLES = UserRoles.USER_ROLES;
	private static final Roles ROLES = Roles.ROLES;

	private final DSLContext dsl;
	private final LogsWriter logsWriter;
	private final ObjectMapper objectMapper = new ObjectMapper();

	public MenusService(DSLContext dsl, LogsWriter logsWriter) {
		this.dsl = dsl;
		this.logsWriter = logsWriter;
	}

	/** userPermissions 的登录态载体（AuthUser 视图或 null）。 */
	public record MenuUser(String id, String permissions) {
	}

	public static MenuUser fromAuthUser(AuthUser user) {
		return user == null ? null : new MenuUser(user.getId(), user.getPermissions());
	}

	/** 一次性聚合当前用户所有启用角色的 role_menus 位（Map<menuId, bits>，禁 N+1）。 */
	private Map<String, Long> buildPermissionMap(String userId) {
		var rows = dsl.select(ROLE_MENUS.MENU_ID, ROLE_MENUS.PERMISSIONS)
				.from(ROLE_MENUS)
				.join(USER_ROLES).on(ROLE_MENUS.ROLE_ID.eq(USER_ROLES.ROLE_ID))
				.join(ROLES).on(USER_ROLES.ROLE_ID.eq(ROLES.ID))
				.where(USER_ROLES.USER_ID.eq(userId).and(ROLES.ENABLED.eq(Boolean.TRUE)))
				.fetch();
		Map<String, Long> map = new HashMap<>();
		for (var row : rows) {
			map.merge(row.value1(), row.value2(), (a, b) -> a | b);
		}
		return map;
	}

	/** 可见菜单 id 集合（直接授权 + 祖先链）；super_admin（全量位）返回 null 免过滤。 */
	private Set<String> buildAllowedMenuIds(MenuUser user) {
		if (user != null && (Permissions.SUPER_ADMIN_BITS_POSITIVE + "").equals(user.permissions())) {
			return null;
		}
		Set<String> directIds = new HashSet<>();
		if (user != null) {
			directIds.addAll(dsl.selectDistinct(ROLE_MENUS.MENU_ID)
					.from(ROLE_MENUS)
					.join(USER_ROLES).on(ROLE_MENUS.ROLE_ID.eq(USER_ROLES.ROLE_ID))
					.join(ROLES).on(USER_ROLES.ROLE_ID.eq(ROLES.ID))
					.where(USER_ROLES.USER_ID.eq(user.id()).and(ROLES.ENABLED.eq(Boolean.TRUE)))
					.fetch(ROLE_MENUS.MENU_ID));
		}
		if (directIds.isEmpty()) {
			return directIds;
		}
		Map<String, String> parentMap = new HashMap<>();
		for (var row : dsl.select(MENUS.ID, MENUS.PARENT_ID).from(MENUS).fetch()) {
			parentMap.put(row.value1(), row.value2());
		}
		Set<String> allowed = new HashSet<>(directIds);
		for (String id : directIds) {
			String cur = parentMap.get(id);
			while (cur != null) {
				if (allowed.contains(cur)) {
					break;
				}
				allowed.add(cur);
				cur = parentMap.get(cur);
			}
		}
		return allowed;
	}

	/** 扁平菜单递归组装成树（children 按 sort 排序，方向可配；Java 排序稳定保持行序兜底）。 */
	private List<MenuNode> buildTree(List<cc.betteradmin.jooq.tables.records.MenusRecord> rows,
			Map<String, Long> permMap, boolean desc) {
		Map<String, MenuNode> nodes = new HashMap<>();
		for (var row : rows) {
			MenuNode node = new MenuNode();
			node.setId(row.getId());
			node.setLabel(row.getLabel());
			node.setI18nKey(row.getI18nKey());
			node.setIcon(row.getIcon());
			node.setTo(row.getTo());
			node.setParentId(row.getParentId());
			node.setSort(row.getSort());
			node.setKeepAlive(row.getKeepAlive());
			node.setHideInMenu(row.getHideInMenu());
			node.setEnabled(row.getEnabled());
			node.setDefaultOpen(row.getDefaultOpen());
			node.setPermissions(Long.toString(row.getPermissions()));
			node.setUserPermissions(permMap.containsKey(row.getId())
					? Long.toString(Permissions.normalizeBits(permMap.get(row.getId())))
					: null);
			node.setChildren(new ArrayList<>());
			nodes.put(row.getId(), node);
		}
		List<MenuNode> roots = new ArrayList<>();
		for (MenuNode node : nodes.values()) {
			if (node.getParentId() != null && nodes.containsKey(node.getParentId())) {
				nodes.get(node.getParentId()).getChildren().add(node);
			} else {
				roots.add(node);
			}
		}
		sortRec(roots, desc);
		return roots;
	}

	/**
	 * 写操作返回的基础节点：不含 children / userPermissions（对齐 Nest 的 rowToBase）。
	 * 这两个键是树接口的可选回填，创建 / 编辑响应不带；MenuWriteNode 通过覆写
	 * getter 的 NON_NULL 注解省略这两个 null 键。
	 */
	private static MenuWriteNode toBaseNode(cc.betteradmin.jooq.tables.records.MenusRecord row) {
		MenuWriteNode node = new MenuWriteNode();
		node.setId(row.getId());
		node.setLabel(row.getLabel());
		node.setI18nKey(row.getI18nKey());
		node.setIcon(row.getIcon());
		node.setTo(row.getTo());
		node.setParentId(row.getParentId());
		node.setSort(row.getSort());
		node.setKeepAlive(row.getKeepAlive());
		node.setHideInMenu(row.getHideInMenu());
		node.setEnabled(row.getEnabled());
		node.setDefaultOpen(row.getDefaultOpen());
		node.setPermissions(Long.toString(row.getPermissions()));
		// 显式置空：即便生成模型的容器默认值不是 null，NON_NULL mixin 也会省略这两个键
		node.setChildren(null);
		node.setUserPermissions(null);
		return node;
	}

	private static void sortRec(List<MenuNode> list, boolean desc) {
		list.sort((a, b) -> desc ? b.getSort() - a.getSort() : a.getSort() - b.getSort());
		for (MenuNode n : list) {
			sortRec(n.getChildren(), desc);
		}
	}

	private List<cc.betteradmin.jooq.tables.records.MenusRecord> allRowsOrdered() {
		return dsl.selectFrom(MENUS)
				.orderBy(MENUS.SORT.asc(), MENUS.CREATED_AT.desc(), MENUS.ID.desc())
				.fetch();
	}

	/** GET /menus — 菜单树（可见性由角色关联决定）。 */
	public List<MenuNode> findTree(MenuUser user) {
		if (user == null) {
			return List.of();
		}
		Set<String> allowedIds = buildAllowedMenuIds(user);
		List<cc.betteradmin.jooq.tables.records.MenusRecord> rows = allRowsOrdered();
		if (allowedIds != null) {
			rows = rows.stream().filter(r -> allowedIds.contains(r.getId())).toList();
		}
		Map<String, Long> permMap = buildPermissionMap(user.id());
		return buildTree(rows, permMap, false);
	}

	/** GET /menus/tree — 管理用全量树（无可见性过滤，search 命中回溯祖先）。 */
	public List<MenuNode> findManageTree(MenuUser user, String search, String order) {
		List<cc.betteradmin.jooq.tables.records.MenusRecord> allRows = allRowsOrdered();
		List<cc.betteradmin.jooq.tables.records.MenusRecord> rows = allRows;
		String normalized = search == null ? null : search.trim();
		if (normalized != null && !normalized.isEmpty()) {
			String pattern = "%" + normalized + "%";
			Set<String> matchedIds = new HashSet<>(dsl.select(MENUS.ID)
					.from(MENUS)
					.where(DSL.condition("{0} ILIKE {1}", MENUS.LABEL, DSL.val(pattern)).or(DSL.condition("{0} ILIKE {1}", MENUS.I18N_KEY, DSL.val(pattern))).or(DSL.condition("{0} ILIKE {1}", MENUS.TO, DSL.val(pattern))))
					.fetch(MENUS.ID));
			if (!matchedIds.isEmpty()) {
				Map<String, String> parentMap = new HashMap<>();
				for (var row : allRows) {
					parentMap.put(row.getId(), row.getParentId());
				}
				Set<String> allowed = new HashSet<>(matchedIds);
				for (String id : matchedIds) {
					String cur = parentMap.get(id);
					while (cur != null) {
						if (allowed.contains(cur)) {
							break;
						}
						allowed.add(cur);
						cur = parentMap.get(cur);
					}
				}
				Set<String> allowedFinal = allowed;
				rows = allRows.stream().filter(r -> allowedFinal.contains(r.getId())).toList();
			} else {
				rows = List.of();
			}
		}
		Map<String, Long> permMap = user == null ? Map.of() : buildPermissionMap(user.id());
		boolean desc = "desc".equals(order);
		return buildTree(rows, permMap, desc);
	}

	/** GET /menus/:id — 单菜单详情（含子树与 userPermissions）。 */
	public MenuNode findOne(String id, MenuUser user) {
		var row = dsl.selectFrom(MENUS).where(MENUS.ID.eq(id)).fetchOne();
		if (row == null) {
			throw new BusinessException(404, "MENU_NOT_FOUND", "菜单不存在");
		}
		Map<String, Long> permMap = user == null ? Map.of() : buildPermissionMap(user.id());
		return buildTree(List.of(row), permMap, false).get(0);
	}

	private void writeLog(String action, String operatorId, String detailJson) {
		try {
			logsWriter.recordOperationLog(action, operatorId, detailJson);
		} catch (Exception e) {
			log.error("[menus] 写入日志失败", e);
		}
	}

	private String toJson(Object detail) {
		try {
			return objectMapper.writeValueAsString(detail);
		} catch (Exception e) {
			return null;
		}
	}

	/** to 非空时校验格式：必须以 / 或 https:// 开头（契约 v1.3）。 */
	private void assertValidTo(String to) {
		if (to == null || to.isEmpty()) {
			return;
		}
		if (!to.startsWith("/") && !to.startsWith("https://")) {
			throw new BusinessException(400, "MENU_TO_INVALID", "路由路径必须以 / 或 https:// 开头");
		}
	}

	/** permissions 格式校验（DTO 层 @Matches(/^-?\d+$/)）：非整数字符串 → 400 VALIDATION_ERROR。 */
	private void validatePermissionsFormat(String raw) {
		if (raw == null) {
			return;
		}
		if (!raw.matches("^-?\\d+$")) {
			throw BusinessException.validation();
		}
	}

	/** 位段合法性校验（assertValidBits）：格式合法但位段非法 → 400 INVALID_OPERATION。 */
	private void assertValidBits(String raw) {
		if (raw == null) {
			return;
		}
		long bits;
		try {
			bits = Long.parseLong(raw);
		} catch (NumberFormatException e) {
			throw new BusinessException(400, "INVALID_OPERATION", "permissions 不是合法的位掩码");
		}
		if (bits == Permissions.SUPER_ADMIN_BITS || bits == Permissions.SUPER_ADMIN_BITS_POSITIVE) {
			return;
		}
		if (bits < 0 || (bits & ~Permissions.ALL_PERMISSION_BITS) != 0) {
			throw new BusinessException(400, "INVALID_OPERATION", "permissions 包含非法权限位");
		}
	}

	/** permissions 可省略；出现时先格式校验（VALIDATION_ERROR）再做位合法性校验（INVALID_OPERATION）。 */
	private void assertValidPermissions(String raw) {
		validatePermissionsFormat(raw);
		assertValidBits(raw);
	}

	private static String blankToNull(String value) {
		return value == null || value.isEmpty() ? null : value;
	}

	/** to 非空时全局唯一（update 排除自身）。 */
	private void assertToUnique(String to, String excludeId) {
		if (to == null || to.isEmpty()) {
			return;
		}
		List<String> ids = dsl.select(MENUS.ID).from(MENUS).where(MENUS.TO.eq(to)).fetch(MENUS.ID);
		for (String id : ids) {
			if (!id.equals(excludeId)) {
				throw new BusinessException(409, "MENU_TO_EXISTS", "路由路径已存在");
			}
		}
	}

	/** 校验父菜单存在性 → 400 MENU_PARENT_INVALID。 */
	private void assertParentExists(String parentId) {
		if (parentId == null || parentId.isEmpty()) {
			return;
		}
		if (!dsl.fetchExists(dsl.selectFrom(MENUS).where(MENUS.ID.eq(parentId)))) {
			throw new BusinessException(400, "MENU_PARENT_INVALID", "父菜单不存在");
		}
	}

	/** 防环：目标父级不得为自身或自身的后代（沿父链向上走回到自身即成环）。 */
	private void assertNotSelfDescendant(String id, String parentId) {
		if (parentId == null || parentId.isEmpty()) {
			return;
		}
		if (parentId.equals(id)) {
			throw new BusinessException(400, "MENU_PARENT_INVALID", "父菜单不合法（不可移动到自身或自身下级菜单下）");
		}
		Map<String, String> parentMap = new HashMap<>();
		for (var row : dsl.select(MENUS.ID, MENUS.PARENT_ID).from(MENUS).fetch()) {
			parentMap.put(row.value1(), row.value2());
		}
		String cursor = parentId;
		Set<String> seen = new HashSet<>();
		while (cursor != null && !seen.contains(cursor)) {
			if (cursor.equals(id)) {
				throw new BusinessException(400, "MENU_PARENT_INVALID", "父菜单不合法（不可移动到自身或自身下级菜单下）");
			}
			seen.add(cursor);
			cursor = parentMap.get(cursor);
		}
	}

	@Transactional
	public MenuNode create(cc.betteradmin.model.MenuCreateRequest dto, String operatorId) {
		return createMenu(dto.getLabel(), dto.getI18nKey(), dto.getIcon(), dto.getTo(), dto.getParentId(),
				dto.getSort(), dto.getKeepAlive(), dto.getHideInMenu(), dto.getEnabled(), dto.getDefaultOpen(),
				dto.getPermissions(), operatorId, false);
	}

	@Transactional
	public MenuNode addChild(String parentId, cc.betteradmin.model.AddChildRequest dto, String operatorId) {
		// DTO 层校验先于父菜单 404（sort ≥ 0、permissions 整数字符串）
		if (dto.getSort() != null && dto.getSort() < 0) {
			throw BusinessException.validation();
		}
		validatePermissionsFormat(dto.getPermissions());
		var parent = dsl.selectFrom(MENUS).where(MENUS.ID.eq(parentId)).fetchOne();
		if (parent == null) {
			throw new BusinessException(404, "MENU_NOT_FOUND", "父菜单不存在");
		}
		return createMenu(dto.getLabel(), dto.getI18nKey(), dto.getIcon(), dto.getTo(), parentId,
				dto.getSort(), dto.getKeepAlive(), dto.getHideInMenu(), dto.getEnabled(), dto.getDefaultOpen(),
				dto.getPermissions(), operatorId, true);
	}

	private MenuNode createMenu(String label, String i18nKey, String icon, String to, String parentId,
			Integer sort, Boolean keepAlive, Boolean hideInMenu, Boolean enabled, Boolean defaultOpen,
			String permissions, String operatorId, boolean parentAsNotFound) {
		// Nest 在 DTO 层 (0)（契约未写 minimum，测试按 Nest 口径断言 400）
		if (sort != null && sort < 0) {
			throw BusinessException.validation();
		}
		assertValidPermissions(permissions);
		assertValidTo(to);
		assertParentExists(parentId);
		assertToUnique(to, null);
		try {
			String id = Ids.nextId();
			var row = dsl.insertInto(MENUS)
					.set(MENUS.ID, id)
					.set(MENUS.LABEL, label)
					// 空串归一为 null（i18nKey 空 = 未设置，to 空 = 目录分组）
					.set(MENUS.I18N_KEY, i18nKey == null || i18nKey.isEmpty() ? null : i18nKey)
					.set(MENUS.ICON, icon)
					.set(MENUS.TO, to == null || to.isEmpty() ? null : to)
					.set(MENUS.PARENT_ID, parentId)
					.set(MENUS.SORT, sort == null ? 0 : sort)
					.set(MENUS.KEEP_ALIVE, keepAlive != null ? keepAlive : Boolean.FALSE)
					.set(MENUS.HIDE_IN_MENU, hideInMenu != null ? hideInMenu : Boolean.FALSE)
					.set(MENUS.ENABLED, enabled != null ? enabled : Boolean.TRUE)
					.set(MENUS.DEFAULT_OPEN, defaultOpen != null ? defaultOpen : Boolean.FALSE)
					.set(MENUS.PERMISSIONS, permissions == null ? 0L : Long.parseLong(permissions))
					.set(MENUS.CREATED_AT, OffsetDateTime.now())
					.set(MENUS.UPDATED_AT, OffsetDateTime.now())
					.returning()
					.fetchOne();
			writeLog("menu.create", operatorId, toJson(Map.of("id", row.getId())));
			return toBaseNode(row);
		} catch (DataAccessException err) {
			BusinessException mapped = PgErrors.translateMenuWrite(err, parentAsNotFound);
			if (mapped != null) {
				throw mapped;
			}
			throw err;
		}
	}

	@Transactional
	public MenuNode update(String id, cc.betteradmin.model.MenuUpdateRequest dto, String operatorId) {
		// DTO 层校验先于 404：sort ≥ 0、permissions 整数字符串
		if (dto.getSort() != null && dto.getSort() < 0) {
			throw BusinessException.validation();
		}
		validatePermissionsFormat(dto.getPermissions());
		var existing = dsl.selectFrom(MENUS).where(MENUS.ID.eq(id)).fetchOne();
		if (existing == null) {
			throw new BusinessException(404, "MENU_NOT_FOUND", "菜单不存在");
		}
		JsonNode body = RequestBodies.currentJson();
		boolean hasTo = RequestBodies.has(body, "to");
		boolean hasParentId = RequestBodies.has(body, "parentId");
		boolean hasI18nKey = RequestBodies.has(body, "i18nKey");
		boolean hasPermissions = RequestBodies.has(body, "permissions");
		if (hasPermissions && dto.getPermissions() == null) {
			throw BusinessException.validation();
		}
		// 未传（undefined）= 保持；显式 null / 空串 = 清空（dto.to || null）
		String effectiveTo = hasTo ? blankToNull(dto.getTo()) : existing.getTo();
		String effectiveParentId = hasParentId ? blankToNull(dto.getParentId()) : existing.getParentId();
		String effectiveI18nKey = hasI18nKey ? blankToNull(dto.getI18nKey()) : existing.getI18nKey();

		assertValidBits(dto.getPermissions());
		assertValidTo(effectiveTo);
		if (effectiveParentId != null) {
			assertNotSelfDescendant(id, effectiveParentId);
			assertParentExists(effectiveParentId);
		}
		assertToUnique(effectiveTo, id);
		try {
			var updated = dsl.update(MENUS)
					.set(MENUS.LABEL, dto.getLabel() != null ? dto.getLabel() : existing.getLabel())
					.set(MENUS.I18N_KEY, effectiveI18nKey)
					.set(MENUS.ICON, dto.getIcon() != null ? dto.getIcon() : existing.getIcon())
					.set(MENUS.TO, effectiveTo)
					.set(MENUS.PARENT_ID, effectiveParentId)
					.set(MENUS.SORT, dto.getSort() != null ? dto.getSort() : existing.getSort())
					.set(MENUS.KEEP_ALIVE, dto.getKeepAlive() != null ? dto.getKeepAlive() : existing.getKeepAlive())
					.set(MENUS.HIDE_IN_MENU, dto.getHideInMenu() != null ? dto.getHideInMenu() : existing.getHideInMenu())
					.set(MENUS.ENABLED, dto.getEnabled() != null ? dto.getEnabled() : existing.getEnabled())
					.set(MENUS.DEFAULT_OPEN, dto.getDefaultOpen() != null ? dto.getDefaultOpen() : existing.getDefaultOpen())
					.set(MENUS.PERMISSIONS, hasPermissions ? Long.parseLong(dto.getPermissions()) : existing.getPermissions())
					.set(MENUS.UPDATED_AT, OffsetDateTime.now())
					.where(MENUS.ID.eq(id))
					.returning()
					.fetchOne();
			writeLog("menu.update", operatorId, toJson(Map.of("id", id)));
			return toBaseNode(updated);
		} catch (DataAccessException err) {
			BusinessException mapped = PgErrors.translateMenuWrite(err, false);
			if (mapped != null) {
				throw mapped;
			}
			throw err;
		}
	}

	/** DELETE /menus/:id — 有子菜单则禁止（行锁 + 409 MENU_HAS_CHILDREN）。 */
	@Transactional
	public Void remove(String id, String operatorId) {
		dsl.transactionResult(config -> {
			var ctx = config.dsl();
			var existing = ctx.selectFrom(MENUS).where(MENUS.ID.eq(id)).forUpdate().fetchOne();
			if (existing == null) {
				throw new BusinessException(404, "MENU_NOT_FOUND", "菜单不存在");
			}
			long cnt = ctx.select(DSL.count()).from(MENUS).where(MENUS.PARENT_ID.eq(id)).fetchOne(0, long.class);
			if (cnt > 0) {
				throw new BusinessException(409, "MENU_HAS_CHILDREN", "该菜单存在子菜单，无法删除");
			}
			ctx.deleteFrom(MENUS).where(MENUS.ID.eq(id)).execute();
			return null;
		});
		writeLog("menu.delete", operatorId, toJson(Map.of("id", id)));
		return null;
	}
}
