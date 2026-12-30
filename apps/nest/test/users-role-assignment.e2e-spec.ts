import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { db } from '@/db/client';
import { menus, roleMenus, roles, userRoles } from '@/db/schema';
import { ALL_PERMISSION_BITS, Permissions, SUPER_ADMIN_BITS } from '@/db/schema/permissions.enum';
import { ensureUserWithRoles, ensureViewerRole, TEST_PASSWORD } from './setup/fixtures';
import { api, closeTestApp, createTestApp, login, type TestApp } from './setup/test-app';

const OPERATOR_ROLE_CODE = 'e2e_user_manager';
const SYS_ADMIN_ROLE_CODE = 'sys_admin';
const SUPER_ADMIN_ROLE_CODE = 'super_admin';
const EXTRA_ROLE_CODE = 'e2e_role_extra';

/** 幂等创建角色，并把「用户管理」菜单权限写到指定值。 */
async function ensureRoleWithBits(code: string, bits: bigint): Promise<string> {
  const [existing] = await db
    .select({ id: roles.id })
    .from(roles)
    .where(eq(roles.code, code))
    .limit(1);
  const roleId =
    existing?.id ??
    (
      await db
        .insert(roles)
        .values({
          id: nanoid(),
          name: `E2E ${code}`,
          code,
          enabled: true,
          sort: 900,
        })
        .returning({ id: roles.id })
    )[0].id;

  if (existing) {
    await db.update(roles).set({ enabled: true }).where(eq(roles.id, roleId));
  }

  const [menu] = await db
    .select({ id: menus.id })
    .from(menus)
    .where(eq(menus.i18nKey, 'menu.users'))
    .limit(1);
  if (!menu) throw new Error('[e2e] seed 菜单 menu.users 缺失，请检查 global-setup');

  await db
    .insert(roleMenus)
    .values({ roleId, menuId: menu.id, permissions: bits })
    .onConflictDoUpdate({
      target: [roleMenus.roleId, roleMenus.menuId],
      set: { permissions: bits },
    });

  return roleId;
}

describe('用户角色分配边界 e2e', () => {
  let app: TestApp;
  let operatorId: string;
  let operatorToken: string;
  let operatorRoleId: string;
  let viewerRoleId: string;
  let sysAdminRoleId: string;
  let superAdminRoleId: string;
  let extraRoleId: string;
  let superAdminTargetId: string | undefined;

  const operatorBits = Permissions.SEARCH.bits | Permissions.ADD.bits | Permissions.EDIT.bits;

  beforeAll(async () => {
    app = await createTestApp();
    await login(app, 'admin', ['admin', '123'].join(''));

    viewerRoleId = await ensureViewerRole();
    operatorRoleId = await ensureRoleWithBits(OPERATOR_ROLE_CODE, operatorBits);
    sysAdminRoleId = await ensureRoleWithBits(SYS_ADMIN_ROLE_CODE, ALL_PERMISSION_BITS);
    superAdminRoleId = await ensureRoleWithBits(SUPER_ADMIN_ROLE_CODE, SUPER_ADMIN_BITS);
    extraRoleId = await ensureRoleWithBits(EXTRA_ROLE_CODE, operatorBits | Permissions.DELETE.bits);
    operatorId = await ensureUserWithRoles('e2e_role_delegator', [operatorRoleId, viewerRoleId]);
    operatorToken = (await login(app, 'e2e_role_delegator', TEST_PASSWORD)).accessToken;
  });

  afterAll(async () => {
    // e2e schema 跨文件共享；禁用本用例角色，避免空角色进入 demo-login 的随机候选池。
    await db.update(roles).set({ enabled: false }).where(eq(roles.id, operatorRoleId));
    await db.update(roles).set({ enabled: false }).where(eq(roles.id, extraRoleId));
    // 恢复“仅 admin 一个活跃超管”的共享初始态，避免干扰 super-admin 保护用例。
    if (superAdminTargetId) {
      await db.delete(userRoles).where(eq(userRoles.userId, superAdminTargetId));
    }
    await closeTestApp(app);
  });

  it('非超管不能给自己分配 super_admin 角色', async () => {
    const res = await api(app, 'PUT', `/users/${operatorId}`, {
      token: operatorToken,
      body: { roleIds: [superAdminRoleId] },
    });

    expect(res.status).toBe(403);
    expect((res.body as { code: string }).code).toBe('ROLE_ASSIGNMENT_FORBIDDEN');
  });

  it('非超管自改资料但角色集合不变可通过', async () => {
    const res = await api(app, 'PUT', `/users/${operatorId}`, {
      token: operatorToken,
      body: { roleIds: [viewerRoleId, operatorRoleId] },
    });

    expect(res.status).toBe(200);
    const body = res.body as { data: { roles: { id: string }[] } };
    expect(new Set(body.data.roles.map((role) => role.id))).toEqual(
      new Set([viewerRoleId, operatorRoleId]),
    );
  });

  it('非超管不能给其他用户分配 sys_admin 角色', async () => {
    const targetId = await ensureUserWithRoles('e2e_role_target', []);
    const res = await api(app, 'PUT', `/users/${targetId}`, {
      token: operatorToken,
      body: { roleIds: [sysAdminRoleId] },
    });

    expect(res.status).toBe(403);
    expect((res.body as { code: string }).code).toBe('ROLE_ASSIGNMENT_FORBIDDEN');
  });

  it('非超管不能通过新建用户分配 super_admin 角色', async () => {
    const res = await api(app, 'POST', '/users', {
      token: operatorToken,
      body: {
        username: 'e2e_role_create_denied',
        email: 'e2e_role_create_denied@e2e.test',
        password: TEST_PASSWORD,
        displayName: '不应被创建',
        roleIds: [superAdminRoleId],
      },
    });

    expect(res.status).toBe(403);
    expect((res.body as { code: string }).code).toBe('ROLE_ASSIGNMENT_FORBIDDEN');
  });

  it('非超管不能摘除其他用户已有的 super_admin 角色', async () => {
    superAdminTargetId = await ensureUserWithRoles('e2e_super_admin_target', [superAdminRoleId]);
    const res = await api(app, 'PUT', `/users/${superAdminTargetId}`, {
      token: operatorToken,
      body: { roleIds: [] },
    });

    expect(res.status).toBe(403);
    expect((res.body as { code: string }).code).toBe('ROLE_ASSIGNMENT_FORBIDDEN');
  });

  it('非超管不能授出自身没有的单个额外权限位', async () => {
    const targetId = await ensureUserWithRoles('e2e_role_extra_target', []);
    const res = await api(app, 'PUT', `/users/${targetId}`, {
      token: operatorToken,
      body: { roleIds: [extraRoleId] },
    });

    expect(res.status).toBe(403);
    expect((res.body as { code: string }).code).toBe('ROLE_ASSIGNMENT_FORBIDDEN');
  });

  it('非超管新建用户时可分配自身权限子集角色', async () => {
    const res = await api(app, 'POST', '/users', {
      token: operatorToken,
      body: {
        username: 'e2e_role_subset_created',
        email: 'e2e_role_subset_created@e2e.test',
        password: TEST_PASSWORD,
        displayName: '子集授权用户',
        roleIds: [viewerRoleId],
      },
    });

    expect(res.status).toBe(200);
    const body = res.body as { data: { roles: { id: string }[] } };
    expect(body.data.roles.map((role) => role.id)).toContain(viewerRoleId);
  });

  it('非超管编辑其他用户时可分配自身权限子集角色', async () => {
    const targetId = await ensureUserWithRoles('e2e_role_target', []);
    const res = await api(app, 'PUT', `/users/${targetId}`, {
      token: operatorToken,
      body: { roleIds: [viewerRoleId] },
    });

    expect(res.status).toBe(200);
    const body = res.body as { data: { roles: { id: string }[] } };
    expect(body.data.roles.map((role) => role.id)).toContain(viewerRoleId);
  });
});
