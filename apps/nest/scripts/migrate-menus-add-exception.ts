import 'dotenv/config';
import 'reflect-metadata';
import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { db } from '../src/db/client';
import { menus, roles, roleMenus } from '../src/db/schema';
import {
  SUPER_ADMIN_BITS,
  SUPER_ADMIN_ROLE_CODE,
} from '../src/db/schema/permissions.enum';

/**
 * 幂等迁移：录入「异常页」菜单树（顶级 + 403 / 404 / 500 三个子页）。
 *
 * 背景：seed 已内置该菜单，但存量库不会因重跑 seed 补齐缺失树（seed 按 i18nKey
 * 幂等、只补缺失节点，需手动执行本脚本）；本脚本用于存量库一次性补录。
 *
 * 行为（重复执行结果不变，幂等；整棵树 + 授权在一个事务内落库）：
 * 1. 按 i18nKey 逐节点查重，不存在才插入（父级 id 取自上一层的查回 / 插入结果）；
 * 2. 顶级「异常页」为目录（to = NULL，避开 menus_to_unique 部分唯一索引）；
 *    子页 to = /exception/403|404|500，keepAlive = false（异常页不缓存）；
 *    全部节点 permissions = 0——纯展示页，不声明按钮位；可见性由 role_menus 关联决定；
 * 3. super_admin 角色对以上菜单补 role_menus 全量位（SUPER_ADMIN_BITS），保证树节点
 *    userPermissions 完整；其余角色由「角色管理」按需授权。
 *
 * 执行：cd apps/nest && npx ts-node scripts/migrate-menus-add-exception.ts
 */
type ExceptionMenuDef = {
  i18nKey: string;
  /** i18n 缺键时的兜底文案（与 seed.ts 同口径） */
  label: string;
  /** lucide kebab-case 图标名 */
  icon: string;
  /** 页面路径；目录为 null */
  to: string | null;
  sort: number;
  keepAlive: boolean;
  children?: ExceptionMenuDef[];
};

const EXCEPTION_MENU_TREE: ExceptionMenuDef = {
  i18nKey: 'menu.exception',
  label: '异常页',
  icon: 'shield-alert',
  to: null,
  sort: 2,
  keepAlive: false,
  children: [
    {
      i18nKey: 'menu.exception.403',
      label: '403',
      icon: 'shield-x',
      to: '/exception/403',
      sort: 0,
      keepAlive: false,
    },
    {
      i18nKey: 'menu.exception.404',
      label: '404',
      icon: 'file-question',
      to: '/exception/404',
      sort: 1,
      keepAlive: false,
    },
    {
      i18nKey: 'menu.exception.500',
      label: '500',
      icon: 'server-crash',
      to: '/exception/500',
      sort: 2,
      keepAlive: false,
    },
  ],
};

const TAG = '[migrate-menus-add-exception]';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** 按 i18nKey 幂等落库一个节点及其子树，返回子树全部菜单 id（含自身） */
async function ensureMenuSubtree(
  tx: Tx,
  def: ExceptionMenuDef,
  parentId: string | null,
  depth: number,
): Promise<string[]> {
  const indent = '  '.repeat(depth);
  const isDirectory = def.to === null;

  const [existing] = await tx
    .select({ id: menus.id })
    .from(menus)
    .where(eq(menus.i18nKey, def.i18nKey))
    .limit(1);

  let id: string;
  if (existing) {
    id = existing.id;
    console.log(`${TAG} ${indent}「${def.label}」已存在(id=${id})，跳过。`);
  } else {
    const [created] = await tx
      .insert(menus)
      .values({
        id: nanoid(),
        label: def.label,
        i18nKey: def.i18nKey,
        icon: def.icon,
        to: def.to,
        parentId,
        sort: def.sort,
        keepAlive: def.keepAlive,
        enabled: true,
        permissions: 0n,
      })
      .returning({ id: menus.id });
    id = created.id;
    console.log(
      `${TAG} ${indent}已插入${isDirectory ? '目录' : '页面'}「${def.label}」(id=${id}${def.to ? `, to=${def.to}` : ''})。`,
    );
  }

  const ids = [id];
  for (const child of def.children ?? []) {
    ids.push(...(await ensureMenuSubtree(tx, child, id, depth + 1)));
  }
  return ids;
}

async function main() {
  await db.transaction(async (tx) => {
    // 1 + 2. 整棵树按 i18nKey 幂等落库
    const menuIds = await ensureMenuSubtree(tx, EXCEPTION_MENU_TREE, null, 0);

    // 3. super_admin 补录全量授权位（其余角色由「角色管理」按需关联）
    const [superAdminRole] = await tx
      .select({ id: roles.id })
      .from(roles)
      .where(eq(roles.code, SUPER_ADMIN_ROLE_CODE));
    if (!superAdminRole) {
      throw new Error(`${TAG} 未找到 super_admin 角色。`);
    }

    await tx
      .insert(roleMenus)
      .values(
        menuIds.map((menuId) => ({
          roleId: superAdminRole.id,
          menuId,
          permissions: SUPER_ADMIN_BITS,
        })),
      )
      .onConflictDoNothing();

    console.log(`${TAG} 菜单树共 ${menuIds.length} 个节点就绪，super_admin 授权已补录。`);
  });
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(`${TAG} 失败:`, err);
    process.exit(1);
  });