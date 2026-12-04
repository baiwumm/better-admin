import "server-only";

import type { AuthUser, MenuNode } from "@/lib/api-types";

import { and, asc, count, desc, eq, ilike, or } from "drizzle-orm";

import { db } from "@/db/client";
import { logs, menus, roleMenus, userRoles, roles } from "@/db/schema";
import { I18N_KEY_PATTERN } from "@/lib/constants";
import {
  ALL_PERMISSION_BITS,
  normalizePermissionBits,
  SUPER_ADMIN_BITS,
  SUPER_ADMIN_BITS_POSITIVE,
} from "@/lib/server/permissions";

/**
 * 菜单服务（与 nest/src/modules/menus/menus.service.ts 的 findTree 一一对齐）。
 *
 * 本文件同时服务两个入口：
 * - app/api/menus/route.ts（契约 GET /api/menus，供客户端 React Query 使用）；
 * - (authenticated) 布局 RSC（服务端直取菜单树并过滤后注入客户端，方案修正二：
 *   菜单权限过滤在服务端完成，客户端只渲染，不二次过滤）。
 */

/**
 * 一次性查询当前用户所有**启用**角色的 role_menus，聚合为 Map<menuId, permissions>。
 * 仅 1 次查询，严格禁止 N+1（database-design.md §1.5）。
 * 停用角色（enabled=false）不参与聚合，实现权限即时回收。
 */
async function buildPermissionMap(
  userId: string,
): Promise<Map<string, bigint>> {
  const rows = await db
    .select({ menuId: roleMenus.menuId, bits: roleMenus.permissions })
    .from(roleMenus)
    .innerJoin(userRoles, eq(roleMenus.roleId, userRoles.roleId))
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(and(eq(userRoles.userId, userId), eq(roles.enabled, true)));

  const map = new Map<string, bigint>();

  for (const r of rows) {
    map.set(r.menuId, (map.get(r.menuId) ?? 0n) | r.bits);
  }

  return map;
}

/**
 * 计算当前用户可访问的菜单 id 集合（含祖先链）。
 *
 * - super_admin（permissions = 全量掩码）：返回 null 表示「全量可见」；
 * - 普通用户：取 role_menus 直接授权的 menu_id 集合，再向上追溯 parent_id
 *   将祖先节点纳入可见范围（保证树形结构完整）。
 */
async function buildAllowedMenuIds(
  user: AuthUser,
  allRows?: (typeof menus.$inferSelect)[],
): Promise<Set<string> | null> {
  // super_admin 免过滤：聚合权限位为全量掩码（对外正数表示）
  if (BigInt(user.permissions) === SUPER_ADMIN_BITS_POSITIVE) {
    return null;
  }

  // 直接授权集合：用户所有**启用**角色在 role_menus 中关联的 menu_id（去重）。
  // 「有关联记录即可见」（database-design.md §1.5 步骤 2）：permissions = 0 的记录同样计入——
  // 目录与纯展示页（异常页 / 演示场）不声明任何按钮位，授权抽屉勾选后写入 0 位记录，
  // 页面可见、只是没有按钮；四端授权抽屉的载荷只含勾选节点，未勾选项不会产生记录。
  const directRows = await db
    .selectDistinct({ menuId: roleMenus.menuId })
    .from(roleMenus)
    .innerJoin(userRoles, eq(roleMenus.roleId, userRoles.roleId))
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .where(and(eq(userRoles.userId, user.id), eq(roles.enabled, true)));

  const directIds = new Set(directRows.map((r) => r.menuId));

  if (directIds.size === 0) {
    // 未授权任何菜单 → 返回空集合（侧边栏无菜单）
    return directIds;
  }

  // 调用方可传入同一次请求已装载的全量菜单，避免重复读取。
  const rows = allRows ?? (await db.select().from(menus));
  const byId = new Map(rows.map((m) => [m.id, m]));

  const allowed = new Set(directIds);

  for (const id of directIds) {
    let cur = byId.get(id);

    while (cur && cur.parentId) {
      if (allowed.has(cur.parentId)) break;
      allowed.add(cur.parentId);
      cur = byId.get(cur.parentId);
    }
  }

  return allowed;
}

function rowToBase(row: typeof menus.$inferSelect) {
  return {
    id: row.id,
    label: row.label,
    i18nKey: row.i18nKey,
    icon: row.icon,
    to: row.to,
    parentId: row.parentId,
    sort: row.sort,
    keepAlive: row.keepAlive,
    hideInMenu: row.hideInMenu,
    enabled: row.enabled,
    defaultOpen: row.defaultOpen,
    permissions: row.permissions.toString(),
  };
}

/** 将扁平菜单列表在内存中递归组装成树（children 按 sort 升序）。 */
function buildTree(
  rows: (typeof menus.$inferSelect)[],
  permMap: Map<string, bigint>,
  order: "asc" | "desc" = "asc",
): MenuNode[] {
  const nodes = new Map<string, MenuNode>();

  for (const row of rows) {
    nodes.set(row.id, {
      ...rowToBase(row),
      userPermissions: permMap.has(row.id)
        ? normalizePermissionBits(permMap.get(row.id) ?? 0n).toString()
        : null,
      children: [],
    });
  }

  const roots: MenuNode[] = [];

  for (const node of nodes.values()) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;

    if (node.parentId && parent) {
      parent.children!.push(node);
    } else {
      roots.push(node);
    }
  }

  const sortRec = (list: MenuNode[]) => {
    list.sort((a, b) => (order === "desc" ? b.sort - a.sort : a.sort - b.sort));
    for (const n of list) sortRec(n.children ?? []);
  };

  sortRec(roots);

  return roots;
}

/**
 * GET /api/menus — 当前用户可见菜单树（含 userPermissions 实际授权位）。
 *
 * 可见性由角色关联决定（database-design.md §1.5）：
 * - 未登录：返回空数组（防御性兜底，正常由 proxy 拦截）；
 * - super_admin：返回完整菜单树；
 * - 普通用户：仅返回其角色关联菜单（含祖先链）组成的树。
 */
export async function findMenuTree(
  user: AuthUser | null,
  allRows?: (typeof menus.$inferSelect)[],
): Promise<MenuNode[]> {
  if (!user) {
    return [];
  }

  // sort 为导航序号语义（小在前，seed 与既有数据均按此口径，见契约 v1.7.2）；
  // createdAt 降序 + id 兜底保证同 sort 值时新菜单在前
  const rows =
    allRows ??
    (await db
      .select()
      .from(menus)
      .orderBy(asc(menus.sort), desc(menus.createdAt), desc(menus.id)));
  const allowedIds = await buildAllowedMenuIds(user, rows);
  const filteredRows =
    allowedIds === null ? rows : rows.filter((r) => allowedIds.has(r.id));

  const permMap = await buildPermissionMap(user.id);

  return buildTree(filteredRows, permMap);
}

/** 同一次请求同时需要可见树与全量路径时复用一次 menus 全表读取（proxy 门卫）。 */
export async function findMenuTreeWithPaths(user: AuthUser): Promise<{
  tree: MenuNode[];
  allPaths: Set<string>;
}> {
  const rows = await db
    .select()
    .from(menus)
    .orderBy(asc(menus.sort), desc(menus.createdAt), desc(menus.id));
  const tree = await findMenuTree(user, rows);
  const allPaths = new Set<string>();

  for (const row of rows) {
    if (row.to) allPaths.add(row.to);
  }

  return { tree, allPaths };
}

/**
 * GET /api/menus/tree — 管理用全量菜单树（契约 v1.3 新增）。
 *
 * 与 findMenuTree 的区别：不做角色可见性过滤——包含 enabled=false / hideInMenu
 * 的全部节点，供菜单管理页与角色授权抽屉使用；userPermissions 仍按当前用户
 * 下发，供前端操作按钮门控。控制器层要求菜单 SEARCH 位。
 */
export async function findManageMenuTree(
  user: AuthUser | null,
  search?: string,
  order: "asc" | "desc" = "asc",
): Promise<MenuNode[]> {
  const allRows = await db.select().from(menus);

  let rows = allRows;
  const normalized = search?.trim();

  if (normalized) {
    const pattern = `%${normalized}%`;
    // 后端模糊搜索：label / i18n_key / to 命中即保留，并回溯祖先链保证树完整
    const matched = await db
      .select({ id: menus.id })
      .from(menus)
      .where(
        or(
          ilike(menus.label, pattern),
          ilike(menus.i18nKey, pattern),
          ilike(menus.to, pattern),
        ),
      );
    const matchedIds = new Set(matched.map((r) => r.id));

    if (matchedIds.size > 0) {
      const byId = new Map(allRows.map((m) => [m.id, m]));
      const allowed = new Set(matchedIds);

      for (const id of matchedIds) {
        let cur = byId.get(id);

        while (cur?.parentId) {
          if (allowed.has(cur.parentId)) break;
          allowed.add(cur.parentId);
          cur = byId.get(cur.parentId);
        }
      }
      rows = allRows.filter((r) => allowed.has(r.id));
    } else {
      rows = [];
    }
  }

  const permMap = user
    ? await buildPermissionMap(user.id)
    : new Map<string, bigint>();

  return buildTree(rows, permMap, order);
}

/* ---------------------------------------------------------------------------
 * 菜单管理（N3c）：findOne / create / addChild / update / remove
 * 与 nest/src/modules/menus/menus.service.ts 的对应方法一一对齐。
 * ------------------------------------------------------------------------- */

import { generateRecordId } from "@/lib/server/ids";
import { ServerApiError } from "@/lib/server/http";

export interface MenuSaveInput {
  /** 更新时可缺省（保留旧值）；创建/新增子菜单由路由层校验必填 */
  label?: string;
  i18nKey?: string | null;
  /** 更新时可缺省（保留旧值）；创建/新增子菜单由路由层校验必填 */
  icon?: string;
  to?: string | null;
  parentId?: string | null;
  sort?: number;
  keepAlive?: boolean;
  hideInMenu?: boolean;
  enabled?: boolean;
  defaultOpen?: boolean;
  /** bigint 位掩码字符串（勾选权限位的 OR） */
  permissions?: string;
}

/**
 * 字段长度与 i18nKey 格式校验：与前端 zod、openapi 契约（MenuCreateRequest，
 * v1.7.0）及 NestJS DTO（@Length/@Matches）对齐；createRow/update 入口统一调用。
 */
function assertFieldLengths(input: MenuSaveInput): void {
  if (input.label !== undefined && input.label.length > 20) {
    throw new ServerApiError(
      400,
      "VALIDATION_ERROR",
      "菜单名称不能超过 20 个字符",
    );
  }
  if (input.i18nKey) {
    if (input.i18nKey.length > 100) {
      throw new ServerApiError(
        400,
        "VALIDATION_ERROR",
        "国际化键不能超过 100 个字符",
      );
    }
    if (!I18N_KEY_PATTERN.test(input.i18nKey)) {
      throw new ServerApiError(
        400,
        "VALIDATION_ERROR",
        "国际化键须为点分格式，如 menu.system",
      );
    }
  }
  if (input.icon !== undefined && input.icon.length > 30) {
    throw new ServerApiError(
      400,
      "VALIDATION_ERROR",
      "图标名称不能超过 30 个字符",
    );
  }
  if (input.to && input.to.length > 200) {
    throw new ServerApiError(
      400,
      "VALIDATION_ERROR",
      "路由路径不能超过 200 个字符",
    );
  }
}

/** to 非空时校验格式：必须以 / 或 https:// 开头（契约 v1.3） */
function assertValidTo(to: string | null | undefined): void {
  if (!to) return;

  if (!to.startsWith("/") && !to.startsWith("https://")) {
    throw new ServerApiError(
      400,
      "MENU_TO_INVALID",
      "路由路径必须以 / 或 https:// 开头",
    );
  }
}

/** 映射菜单写入期间由唯一索引或父级外键产生的并发冲突。 */
function handleMenuWriteError(
  error: unknown,
  parentMissing: "not-found" | "invalid",
): never {
  const err = error as {
    constraint?: string;
    constraint_name?: string;
    cause?: { constraint?: string; constraint_name?: string };
  };
  const constraint =
    err?.constraint ??
    err?.constraint_name ??
    err?.cause?.constraint ??
    err?.cause?.constraint_name ??
    "";

  if (constraint.includes("menus_to_unique")) {
    throw new ServerApiError(409, "MENU_TO_EXISTS", "路由路径已存在");
  }
  if (constraint.includes("menus_parent_id_menus_id_fk")) {
    if (parentMissing === "not-found") {
      throw new ServerApiError(404, "MENU_NOT_FOUND", "父菜单不存在");
    }
    throw new ServerApiError(400, "MENU_PARENT_INVALID", "父菜单不存在");
  }

  throw error;
}

/** to 非空时全局唯一（update 场景排除自身），部分唯一索引兜底（契约 v1.3） */
async function assertToUnique(
  to: string | null | undefined,
  excludeId?: string,
): Promise<void> {
  if (!to) return;

  const rows = await db
    .select({ id: menus.id })
    .from(menus)
    .where(eq(menus.to, to));

  if (rows.some((r) => r.id !== excludeId)) {
    throw new ServerApiError(409, "MENU_TO_EXISTS", "路由路径已存在");
  }
}

async function writeMenuLog(
  action: string,
  operatorId: string | null,
  detail?: unknown,
): Promise<void> {
  try {
    await db.insert(logs).values({
      id: generateRecordId(),
      type: "operation",
      userId: operatorId,
      action,
      detail: detail === undefined ? null : detail,
    });
  } catch (err) {
    console.error("[menus] 写入日志失败:", err);
  }
}

/** 校验菜单权限位：必须是合法权限位的组合（或全量位 -1n / 正数 2^63-1），与 roles.service 同口径 */
function assertValidPermissions(raw: string | undefined | null): void {
  if (raw === undefined || raw === null) return;

  let bits: bigint;

  try {
    bits = BigInt(raw);
  } catch {
    throw new ServerApiError(
      400,
      "INVALID_OPERATION",
      "permissions 不是合法的位掩码",
    );
  }

  if (bits === SUPER_ADMIN_BITS || bits === SUPER_ADMIN_BITS_POSITIVE) return;

  if (bits < 0n || (bits & ~ALL_PERMISSION_BITS) !== 0n) {
    throw new ServerApiError(
      400,
      "INVALID_OPERATION",
      "permissions 包含非法权限位",
    );
  }
}

/** 校验父菜单存在性（create / update 移动场景） */
async function assertParentExists(
  parentId: string | null | undefined,
): Promise<void> {
  if (!parentId) return;

  const parent = await db.query.menus.findFirst({
    where: eq(menus.id, parentId),
  });

  if (!parent) {
    throw new ServerApiError(400, "MENU_PARENT_INVALID", "父菜单不存在");
  }
}

/**
 * 防环校验：目标父级不得为自身或自身的后代菜单。
 * 从新 parentId 沿父链向上走，回到自身即成环（与 depts.service 同口径）。
 */
async function assertNotSelfDescendant(
  id: string,
  parentId: string | null,
): Promise<void> {
  if (!parentId) return;

  if (parentId === id) {
    throw new ServerApiError(
      400,
      "MENU_PARENT_INVALID",
      "父菜单不合法（不可移动到自身或自身下级菜单下）",
    );
  }

  const rows = await db
    .select({ id: menus.id, parentId: menus.parentId })
    .from(menus);
  const parentMap = new Map(rows.map((r) => [r.id, r.parentId]));
  let cursor: string | null | undefined = parentId;
  const seen = new Set<string>();

  while (cursor && !seen.has(cursor)) {
    if (cursor === id) {
      throw new ServerApiError(
        400,
        "MENU_PARENT_INVALID",
        "父菜单不合法（不可移动到自身或自身下级菜单下）",
      );
    }
    seen.add(cursor);
    cursor = parentMap.get(cursor) ?? null;
  }
}

async function createMenuRow(
  dto: MenuSaveInput,
  operatorId: string | null,
  parentId?: string,
  parentMissing: "not-found" | "invalid" = "invalid",
): Promise<MenuNode> {
  assertFieldLengths(dto);
  assertValidPermissions(dto.permissions);
  assertValidTo(dto.to);
  await assertToUnique(dto.to ?? null);
  await assertParentExists(parentId ?? dto.parentId ?? null);

  try {
    const [row] = await db
      .insert(menus)
      .values({
        id: generateRecordId(),
        // label/icon 创建场景由路由层校验必填（类型上兼容部分更新语义）
        label: dto.label ?? "",
        // 空串归一为 null：i18nKey 空 = 未设置，to 空 = 目录分组
        i18nKey: dto.i18nKey || null,
        icon: dto.icon ?? "circle",
        to: dto.to || null,
        parentId: parentId ?? dto.parentId ?? null,
        sort: dto.sort ?? 0,
        keepAlive: dto.keepAlive ?? false,
        hideInMenu: dto.hideInMenu ?? false,
        enabled: dto.enabled ?? true,
        defaultOpen: dto.defaultOpen ?? false,
        permissions: BigInt(dto.permissions ?? "0"),
      })
      .returning();

    await writeMenuLog("menu.create", operatorId, { id: row.id });

    const tree = buildTree([row], new Map());

    return tree[0]!;
  } catch (error) {
    handleMenuWriteError(error, parentMissing);
  }
}

/** POST /api/menus — 创建顶级/指定父级菜单。 */
export async function createMenu(
  dto: MenuSaveInput,
  operatorId: string | null,
): Promise<MenuNode> {
  return createMenuRow(dto, operatorId);
}

/** POST /api/menus/:id/add-child — 新增子菜单（父菜单必须存在）。 */
export async function addChildMenu(
  parentId: string,
  dto: MenuSaveInput,
  operatorId: string | null,
): Promise<MenuNode> {
  const parent = await db.query.menus.findFirst({
    where: eq(menus.id, parentId),
  });

  if (!parent) {
    throw new ServerApiError(404, "MENU_NOT_FOUND", "父菜单不存在");
  }

  return createMenuRow(dto, operatorId, parentId, "not-found");
}

/** GET /api/menus/:id — 单菜单详情（含子树与 userPermissions）。 */
export async function findMenu(
  id: string,
  user: AuthUser | null,
): Promise<MenuNode> {
  const row = await db.query.menus.findFirst({ where: eq(menus.id, id) });

  if (!row) {
    throw new ServerApiError(404, "MENU_NOT_FOUND", "菜单不存在");
  }

  const permMap = user
    ? await buildPermissionMap(user.id)
    : new Map<string, bigint>();

  return buildTree([row], permMap)[0]!;
}

/** PUT /api/menus/:id — 更新（to 传 null 表示清空路由，转为目录节点）。 */
export async function updateMenu(
  id: string,
  dto: MenuSaveInput,
  operatorId: string | null,
): Promise<MenuNode> {
  const existing = await db.query.menus.findFirst({ where: eq(menus.id, id) });

  if (!existing) {
    throw new ServerApiError(404, "MENU_NOT_FOUND", "菜单不存在");
  }

  // UpdateMenuDto 部分更新语义：to 用 === undefined 判断（允许显式 null 清空）
  const effectiveTo =
    (dto as { to?: string | null }).to === undefined
      ? existing.to
      : dto.to || null;
  // 未传 = 保持不变；传 null / 空串 = 清空父级（契约字段 nullable）
  const effectiveParentId =
    dto.parentId === undefined ? existing.parentId : dto.parentId || null;

  assertFieldLengths(dto);
  assertValidPermissions(dto.permissions);
  assertValidTo(effectiveTo);
  await assertToUnique(effectiveTo, id);

  if (effectiveParentId) {
    await assertNotSelfDescendant(id, effectiveParentId);
    await assertParentExists(effectiveParentId);
  }

  try {
    const [row] = await db
      .update(menus)
      .set({
        label: dto.label ?? existing.label,
        i18nKey:
          dto.i18nKey === undefined ? existing.i18nKey : dto.i18nKey || null,
        icon: dto.icon ?? existing.icon,
        to: effectiveTo,
        parentId: effectiveParentId,
        sort: dto.sort ?? existing.sort,
        keepAlive: dto.keepAlive ?? existing.keepAlive,
        hideInMenu: dto.hideInMenu ?? existing.hideInMenu,
        enabled: dto.enabled ?? existing.enabled,
        defaultOpen: dto.defaultOpen ?? existing.defaultOpen,
        permissions:
          dto.permissions === undefined
            ? existing.permissions
            : BigInt(dto.permissions),
        updatedAt: new Date().toISOString(),
      })
      .where(eq(menus.id, id))
      .returning();

    await writeMenuLog("menu.update", operatorId, { id });

    const tree = buildTree([row], new Map());

    return tree[0]!;
  } catch (error) {
    handleMenuWriteError(error, "invalid");
  }
}

/** DELETE /api/menus/:id — 有子菜单则禁止删除（409 MENU_HAS_CHILDREN）。 */
export async function removeMenu(
  id: string,
  operatorId: string | null,
): Promise<null> {
  await db.transaction(async (tx) => {
    const [existing] = await tx
      .select({ id: menus.id })
      .from(menus)
      .where(eq(menus.id, id))
      .for("update");

    if (!existing) {
      throw new ServerApiError(404, "MENU_NOT_FOUND", "菜单不存在");
    }

    const [{ count: childCount }] = await tx
      .select({ count: count() })
      .from(menus)
      .where(eq(menus.parentId, id));

    if (childCount > 0) {
      throw new ServerApiError(
        409,
        "MENU_HAS_CHILDREN",
        "该菜单存在子菜单，无法删除",
      );
    }

    await tx.delete(menus).where(eq(menus.id, id));
  });

  await writeMenuLog("menu.delete", operatorId, { id });

  return null;
}

/** 全量菜单可达路径集合（不分用户；供 proxy 区分「真实路由但无权」与「不存在的路由」）。 */
export async function getAllMenuPaths(): Promise<Set<string>> {
  // menus 无软删列（Nest 端为硬删除），无需过滤
  const rows = await db.select({ to: menus.to }).from(menus);

  const paths = new Set<string>();

  for (const r of rows) {
    if (r.to) paths.add(r.to);
  }

  return paths;
}
