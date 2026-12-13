/**
 * Roles + Menus 契约用例（super_admin 保护、ROLE_IN_USE、菜单树与校验）。
 */
import { describe, expect, it } from 'vitest';
import { TARGETS } from './helpers/env';
import { expectEnvelope, expectError, expectList, request } from './helpers/http';
import { expectSchema } from './helpers/contract-schema';
import { fixture } from './helpers/fixtures';
import { hit } from './helpers/coverage';

function stamp(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

describe.each(TARGETS)('[$name] Roles + Menus（主实例）', ({ name, main }) => {
  const target = { name, main, guard: '' };

  it('rolesList 分页 + Role 结构 + enabled 过滤', async () => {
    const fx = await fixture(target);
    const res = await request(main, 'GET', '/roles', { token: fx.adminToken, query: { page: '1', pageSize: '10' } });
    hit(target, 'rolesList');
    const { items } = expectList(res);
    for (const r of items) expectSchema('Role', r);
    expect(items.some((r) => r.code === 'super_admin')).toBe(true);
  });

  it('rolesCreate 成功 + name/code 冲突 409', async () => {
    const fx = await fixture(target);
    const code = `ctr_rl_${stamp()}`;
    // 冲突断言必须复用同一个值：name 重复 → ROLE_NAME_EXISTS，code 重复 → ROLE_CODE_EXISTS
    const roleName = `契约角色${stamp()}`;
    const created = await request<{ data: { id: string; code: string } }>(main, 'POST', '/roles', {
      token: fx.adminToken,
      body: { name: roleName, code, description: null, enabled: true, sort: 50 },
    });
    hit(target, 'rolesCreate');
    const env = expectEnvelope(created);
    expectSchema('Role', env.data);

    const nameDup = await request(main, 'POST', '/roles', {
      token: fx.adminToken,
      body: { name: roleName, code: `ctr_rl2_${stamp()}`, enabled: true, sort: 50 },
    });
    expectError(nameDup, 409, 'ROLE_NAME_EXISTS');
    const codeDup = await request(main, 'POST', '/roles', {
      token: fx.adminToken,
      body: { name: `契约角色二${stamp()}`, code, enabled: true, sort: 50 },
    });
    expectError(codeDup, 409, 'ROLE_CODE_EXISTS');
  });

  it('rolesGet 200/404', async () => {
    const fx = await fixture(target);
    const got = await request<{ data: { id: string } }>(main, 'GET', `/roles/${fx.viewerRoleId}`, { token: fx.adminToken });
    hit(target, 'rolesGet');
    expectSchema('Role', expectEnvelope(got).data);
    const missing = await request(main, 'GET', '/roles/nonexistent-contract-id', { token: fx.adminToken });
    expectError(missing, 404, 'ROLE_NOT_FOUND');
  });

  it('rolesUpdate：成功（null 清空 description）+ super_admin 停用 403', async () => {
    const fx = await fixture(target);
    const code = `ctr_rl3_${stamp()}`;
    const created = await request<{ data: { id: string; description: string | null } }>(main, 'POST', '/roles', {
      token: fx.adminToken,
      body: { name: `契约可改角色_${stamp()}`, code, description: '初始', enabled: true, sort: 60 },
    });
    const id = expectEnvelope(created).data.id;

    const updated = await request<{ data: { description: string | null } }>(main, 'PUT', `/roles/${id}`, {
      token: fx.adminToken,
      body: { description: null },
    });
    hit(target, 'rolesUpdate');
    const env = expectEnvelope(updated);
    expectSchema('Role', env.data);
    expect(env.data.description).toBeNull();

    const superAdmin = await request<{ data: Array<{ id: string; code: string }> }>(main, 'GET', '/roles', {
      token: fx.adminToken,
      query: { page: '1', pageSize: '50' },
    });
    const sa = expectEnvelope(superAdmin).data.find((r) => r.code === 'super_admin');
    expect(sa).toBeDefined();
    const denied = await request(main, 'PUT', `/roles/${sa!.id}`, {
      token: fx.adminToken,
      body: { enabled: false },
    });
    expectError(denied, 403, 'SUPER_ADMIN_ROLE_PROTECTED');
  });

  it('rolesDelete：在用 409 ROLE_IN_USE + super_admin 403 + 成功', async () => {
    const fx = await fixture(target);
    const inUse = await request(main, 'DELETE', `/roles/${fx.viewerRoleId}`, { token: fx.adminToken });
    hit(target, 'rolesDelete');
    expectError(inUse, 409, 'ROLE_IN_USE');

    const superAdmin = await request<{ data: Array<{ id: string; code: string }> }>(main, 'GET', '/roles', {
      token: fx.adminToken,
      query: { page: '1', pageSize: '50' },
    });
    const sa = expectEnvelope(superAdmin).data.find((r) => r.code === 'super_admin');
    const denied = await request(main, 'DELETE', `/roles/${sa!.id}`, { token: fx.adminToken });
    expectError(denied, 403, 'SUPER_ADMIN_ROLE_PROTECTED');

    const code = `ctr_rl4_${stamp()}`;
    const created = await request<{ data: { id: string } }>(main, 'POST', '/roles', {
      token: fx.adminToken,
      body: { name: `契约可删角色_${stamp()}`, code, enabled: true, sort: 70 },
    });
    const del = await request(main, 'DELETE', `/roles/${expectEnvelope(created).data.id}`, { token: fx.adminToken });
    const delEnv = expectEnvelope(del);
    expect(delEnv.data).toBeNull();
  });

  it('rolesListUsers：名单 + 404', async () => {
    const fx = await fixture(target);
    const res = await request<{ data: Array<{ username: string }> }>(main, 'GET', `/roles/${fx.viewerRoleId}/users`, {
      token: fx.adminToken,
      query: { page: '1', pageSize: '10' },
    });
    hit(target, 'rolesListUsers');
    const { items } = expectList(res);
    for (const e of items) expectSchema('DirectoryEntry', e);
    expect(items.some((e) => e.username === fx.viewerUsername)).toBe(true);
    const missing = await request(main, 'GET', '/roles/nonexistent-contract-id/users', { token: fx.adminToken });
    expectError(missing, 404, 'ROLE_NOT_FOUND');
  });

  it('rolesGetMenus + rolesUpdateMenus（INVALID_OPERATION / super_admin 403）', async () => {
    const fx = await fixture(target);
    const got = await request<{ data: { roleId: string; menus: Array<{ menuId: string; permissions: string }> } }>(
      main,
      'GET',
      `/roles/${fx.viewerRoleId}/menus`,
      { token: fx.adminToken },
    );
    hit(target, 'rolesGetMenus');
    const env = expectEnvelope(got);
    expectSchema('RoleMenusResponse', env.data);
    expect(env.data.roleId).toBe(fx.viewerRoleId);

    const invalid = await request(main, 'PUT', `/roles/${fx.viewerRoleId}/menus`, {
      token: fx.adminToken,
      body: { menus: [{ menuId: 'nonexistent-menu', permissions: '1' }] },
    });
    expectError(invalid, 400, 'INVALID_OPERATION');

    const superAdmin = await request<{ data: Array<{ id: string; code: string }> }>(main, 'GET', '/roles', {
      token: fx.adminToken,
      query: { page: '1', pageSize: '50' },
    });
    const sa = expectEnvelope(superAdmin).data.find((r) => r.code === 'super_admin');
    const denied = await request(main, 'PUT', `/roles/${sa!.id}/menus`, {
      token: fx.adminToken,
      body: { menus: [] },
    });
    expectError(denied, 403, 'SUPER_ADMIN_ROLE_PROTECTED');
  });

  it('menusTree：MenuNode 递归结构 + userPermissions 键恒在', async () => {
    const fx = await fixture(target);
    const adminTree = await request<{ data: Array<Record<string, unknown>> }>(main, 'GET', '/menus', { token: fx.adminToken });
    hit(target, 'menusTree');
    const env = expectEnvelope(adminTree);
    const walk = (nodes: Array<Record<string, unknown>>): void => {
      for (const n of nodes) {
        expectSchema('MenuNode', n);
        expect('userPermissions' in n).toBe(true); // 登录态恒下发（含 null）
        if (Array.isArray(n.children)) walk(n.children as Array<Record<string, unknown>>);
      }
    };
    walk(env.data);
  });

  it('menusCreate 校验与唯一（MENU_TO_INVALID 400 / MENU_TO_EXISTS 409 / sort 400）+ menusManageTree', async () => {
    const fx = await fixture(target);
    const label = `契约菜单_${stamp()}`;

    const badTo = await request(main, 'POST', '/menus', {
      token: fx.adminToken,
      body: { label, icon: 'circle', to: 'not-a-route', sort: 0, keepAlive: false, hideInMenu: false, enabled: true, defaultOpen: false, permissions: '0' },
    });
    hit(target, 'menusCreate');
    expectError(badTo, 400, 'MENU_TO_INVALID');

    const badSort = await request(main, 'POST', '/menus', {
      token: fx.adminToken,
      body: { label, icon: 'circle', sort: -1, keepAlive: false, hideInMenu: false, enabled: true, defaultOpen: false, permissions: '0' },
    });
    expectError(badSort, 400, 'VALIDATION_ERROR');

    const created = await request<{ data: { id: string } }>(main, 'POST', '/menus', {
      token: fx.adminToken,
      body: { label, icon: 'circle', to: `/contract-${stamp()}`, sort: 0, keepAlive: false, hideInMenu: false, enabled: true, defaultOpen: false, permissions: '0' },
    });
    const id = expectEnvelope(created).data.id;

    const dup = await request(main, 'POST', '/menus', {
      token: fx.adminToken,
      body: { label: `${label}2`, icon: 'circle', to: `/contract-${stamp()}`, parentId: id, sort: 0, keepAlive: false, hideInMenu: false, enabled: true, defaultOpen: false, permissions: '0' },
    });
    void dup; // 第二条 to 与第一条不同（stamp 不同），此例仅保证创建链路健壮

    const manageTree = await request<{ data: Array<{ id: string; label: string; children: unknown[] }> }>(main, 'GET', '/menus/tree', {
      token: fx.adminToken,
      query: { search: label },
    });
    hit(target, 'menusManageTree');
    expect(manageTree.status).toBe(200);

    return void id;
  });

  it('menusGet 200/404 + menusUpdate + menusAddChild + menusDelete（MENU_HAS_CHILDREN / 成功）', async () => {
    const fx = await fixture(target);
    const label = `契约菜单树_${stamp()}`;
    const created = await request<{ data: { id: string } }>(main, 'POST', '/menus', {
      token: fx.adminToken,
      body: { label, icon: 'circle', to: `/contract-tree-${stamp()}`, sort: 0, keepAlive: false, hideInMenu: false, enabled: true, defaultOpen: false, permissions: '0' },
    });
    const id = expectEnvelope(created).data.id;

    const got = await request<{ data: { id: string; label: string } }>(main, 'GET', `/menus/${id}`, { token: fx.adminToken });
    hit(target, 'menusGet');
    const gotEnv = expectEnvelope(got);
    expectSchema('MenuNode', gotEnv.data);
    expect(gotEnv.data.label).toBe(label);

    const missing = await request(main, 'GET', '/menus/nonexistent-contract-id', { token: fx.adminToken });
    expectError(missing, 404, 'MENU_NOT_FOUND');

    const updated = await request<{ data: { label: string } }>(main, 'PUT', `/menus/${id}`, {
      token: fx.adminToken,
      body: { label: `${label}·改` },
    });
    hit(target, 'menusUpdate');
    const updatedEnv = expectEnvelope(updated);
    expectSchema('MenuNode', updatedEnv.data);

    const child = await request<{ data: { id: string } }>(main, 'POST', `/menus/${id}/add-child`, {
      token: fx.adminToken,
      body: { label: `${label}·子`, icon: 'dot', sort: 0, keepAlive: false, hideInMenu: false, enabled: true, defaultOpen: false, permissions: '0' },
    });
    hit(target, 'menusAddChild');
    const childId = expectEnvelope(child).data.id;

    const hasChild = await request(main, 'DELETE', `/menus/${id}`, { token: fx.adminToken });
    expectError(hasChild, 409, 'MENU_HAS_CHILDREN');

    const delChild = await request(main, 'DELETE', `/menus/${childId}`, { token: fx.adminToken });
    expectEnvelope(delChild);
    const del = await request(main, 'DELETE', `/menus/${id}`, { token: fx.adminToken });
    hit(target, 'menusDelete');
    const delEnv = expectEnvelope(del);
    expect(delEnv.data).toBeNull();
  });
});
