/**
 * Permissions + Users 契约用例（RBAC、保护码族、批量、令牌版本联动）。
 */
import { describe, expect, it } from 'vitest';
import { ADMIN_PASSWORD, ADMIN_USER, TARGETS } from './helpers/env';
import { expectEnvelope, expectError, expectList, request } from './helpers/http';
import { expectSchema } from './helpers/contract-schema';
import { createDisposableUser, fixture } from './helpers/fixtures';
import { hit } from './helpers/coverage';

describe.each(TARGETS)('[$name] Permissions + Users（主实例）', ({ name, main }) => {
  const target = { name, main, guard: '' };

  it('S1 permissionsList：bits 数字特例 + EXPORT label 以 Nest 口径断言（X1 豁免）', async () => {
    const fx = await fixture(target);
    const res = await request<{ data: Array<{ value: string; label: string; bits: number; icon: string }> }>(
      main,
      'GET',
      '/permissions',
      { token: fx.adminToken },
    );
    hit(target, 'permissionsList');
    const env = expectEnvelope(res);
    expect(Array.isArray(env.data)).toBe(true);
    expect(env.data.length).toBeGreaterThanOrEqual(10);
    for (const item of env.data) {
      expect(typeof item.bits).toBe('number'); // 全契约唯一数字位掩码
      expectSchema('PermissionItem', item);
    }
    if (name === 'nest') {
      const exportItem = env.data.find((p) => p.value === 'EXPORT');
      expect(exportItem?.label).toBe('导出');
    } else {
      // X1：Next / Nuxt label 为英文键名，仅断言存在
      expect(env.data.some((p) => p.value === 'EXPORT')).toBe(true);
    }
  });

  it('S1 usersList 分页 + User 结构（tags 可空，X2 对 Next/Nuxt 归一口径豁免）；S2 受限角色 SEARCH 位放行；P1 无写位 403', async () => {
    const fx = await fixture(target);
    const res = await request(main, 'GET', '/users', { token: fx.adminToken, query: { page: '1', pageSize: '10' } });
    hit(target, 'usersList');
    const { items, pagination } = expectList(res);
    for (const u of items) expectSchema('User', u);
    expect(items.some((u) => u.username === ADMIN_USER)).toBe(true);
    expect(pagination.page).toBe(1);

    // 受限角色（仅 SEARCH 位）放行读
    const viewerList = await request(main, 'GET', '/users', { token: fx.viewerToken, query: { page: '1', pageSize: '10' } });
    expectEnvelope(viewerList);

    // 无 ADD 位：创建被拒
    const denied = await request(main, 'POST', '/users', {
      token: fx.viewerToken,
      body: { username: 'nope_ctr', email: 'nope_ctr@contract.test', password: 'NopePass1A', displayName: 'x', roleIds: [] },
    });
    expectError(denied, 403, 'FORBIDDEN');
  });

  it('usersList 排序：sort/order 生效、非白名单值静默回落默认列（契约 v1.14.10 说明）', async () => {
    const fx = await fixture(target);
    const page = { page: '1', pageSize: '50' };

    const usernamesBy = async (query: Record<string, string>): Promise<string[]> => {
      const res = await request<{ data: Array<{ username: string }> }>(main, 'GET', '/users', { token: fx.adminToken, query });
      const { items, pagination } = expectList(res);
      expect(pagination.total, '用户数超出单页，逆序判据在分页下不成立').toBeLessThanOrEqual(50);
      return items.map((u) => u.username);
    };

    // 登录名唯一 → 「asc 的逆序 = desc」精确成立，与数据库 collation 无关
    const asc = await usernamesBy({ ...page, sort: 'username', order: 'asc' });
    hit(target, 'usersList');
    expect(new Set(asc).size).toBe(asc.length);
    expect(await usernamesBy({ ...page, sort: 'username', order: 'desc' })).toEqual([...asc].reverse());

    // 非白名单 sort：回落默认列 createdAt 降序，与不带 sort 完全一致
    expect(await usernamesBy({ ...page, sort: 'not_a_column' })).toEqual(await usernamesBy(page));
  });

  it('S1-S5 usersCreate（成功 / 冲突 / 校验 / roleIds 超 5）', async () => {
    const fx = await fixture(target);
    const username = `ctr_new_${Date.now().toString(36)}`;
    const created = await request<{ data: { id: string; status: string } }>(main, 'POST', '/users', {
      token: fx.adminToken,
      body: { username, email: `${username}@contract.test`, password: 'NewUser1A', displayName: '契约新用户', roleIds: [fx.viewerRoleId] },
    });
    hit(target, 'usersCreate');
    const env = expectEnvelope(created);
    // 写操作走读路径组装后响应即为公开视图（GAP-REPORT §8.1 已修复，严格校验）
    expectSchema('User', env.data);
    expect(env.data.status).toBe('active');

    const dup = await request(main, 'POST', '/users', {
      token: fx.adminToken,
      body: { username, email: `other_${username}@contract.test`, password: 'NewUser1A', displayName: 'x', roleIds: [] },
    });
    expectError(dup, 409, 'USERNAME_EXISTS');

    const dupEmail = await request(main, 'POST', '/users', {
      token: fx.adminToken,
      body: { username: `${username}_x`, email: `${username}@contract.test`, password: 'NewUser1A', displayName: 'x', roleIds: [] },
    });
    expectError(dupEmail, 409, 'EMAIL_EXISTS');

    const badRole = await request(main, 'POST', '/users', {
      token: fx.adminToken,
      body: { username: `${username}_r`, email: `r_${username}@contract.test`, password: 'NewUser1A', displayName: 'x', roleIds: ['nonexistent-role'] },
    });
    expectError(badRole, 400, 'VALIDATION_ERROR');

    // roleIds 超 5（凑齐 6 个角色 id：既有角色 + 现建）
    const rolesList = await request<{ data: Array<{ id: string }> }>(main, 'GET', '/roles', { token: fx.adminToken, query: { page: '1', pageSize: '50' } });
    const ids = expectEnvelope(rolesList).data.map((r) => r.id);
    while (ids.length < 6) {
      const extra = await request<{ data: { id: string } }>(main, 'POST', '/roles', {
        token: fx.adminToken,
        body: { name: `填充角色${ids.length}`, code: `ctr_fill_${Date.now().toString(36)}_${ids.length}`, enabled: true, sort: 99 },
      });
      ids.push(expectEnvelope(extra).data.id);
    }
    const tooMany = await request(main, 'POST', '/users', {
      token: fx.adminToken,
      body: { username: `${username}_m`, email: `m_${username}@contract.test`, password: 'NewUser1A', displayName: 'x', roleIds: ids.slice(0, 6) },
    });
    expectError(tooMany, 400, 'VALIDATION_ERROR');
  });

  it('usersGet 200/404 + usersUpdate 保护码族 + 409', async () => {
    const fx = await fixture(target);
    const user = await createDisposableUser(fx, [fx.viewerRoleId]);

    const got = await request<{ data: { id: string } }>(main, 'GET', `/users/${user.id}`, { token: fx.adminToken });
    hit(target, 'usersGet');
    const gotEnv = expectEnvelope(got);
    expectSchema('User', gotEnv.data);

    const missing = await request(main, 'GET', '/users/nonexistent-contract-id', { token: fx.adminToken });
    expectError(missing, 404, 'USER_NOT_FOUND');

    const selfOp = await request(main, 'PUT', `/users/${fx.viewerUserId}`, {
      token: fx.viewerToken,
      body: { displayName: 'self' },
    });
    // 受限用户对他人操作被 403 拦截（无 EDIT 位），SELF 操作语义由管理员本人触发
    expect([403, 400]).toContain(selfOp.status);

    const selfByAdmin = await request(main, 'PUT', `/users/${fx.viewerUserId}`, {
      token: fx.adminToken,
      body: { displayName: `改名受限用户${Date.now().toString(36)}` },
    });
    hit(target, 'usersUpdate');
    expectSchema('User', expectEnvelope(selfByAdmin).data);

    // SELF 保护：实现只在「停用受保护用户」路径调用 assertTargetOperable（编辑资料
    // 不受限）——对本人请求停用命中 400 SELF_OPERATION_FORBIDDEN
    const me = await request<{ data: { id: string } }>(main, 'GET', '/auth/me', { token: fx.adminToken });
    const adminId = expectEnvelope(me).data.id;
    const selfDisable = await request(main, 'PUT', `/users/${adminId}`, {
      token: fx.adminToken,
      body: { status: 'disabled' },
    });
    expectError(selfDisable, 400, 'SELF_OPERATION_FORBIDDEN');

    const renamed = await request(main, 'PUT', `/users/${user.id}`, {
      token: fx.adminToken,
      body: { displayName: '改名弃置' },
    });
    // 同上：写操作响应为公开视图（§8.1 已修）
    expectSchema('User', expectEnvelope(renamed).data);
  });

  it('usersBatchDelete：成功 + INVALID_OPERATION + ADMIN_USER_PROTECTED', async () => {
    const fx = await fixture(target);
    const u1 = await createDisposableUser(fx, [fx.viewerRoleId]);
    const u2 = await createDisposableUser(fx, [fx.viewerRoleId]);

    const del = await request(main, 'DELETE', '/users', { token: fx.adminToken, query: { ids: `${u1.id},${u2.id}` } });
    hit(target, 'usersBatchDelete');
    const env = expectEnvelope(del);
    expect(env.data).toBeNull();

    const invalid = await request(main, 'DELETE', '/users', { token: fx.adminToken, query: { ids: 'nonexistent-id' } });
    expectError(invalid, 400, 'INVALID_OPERATION');

    const me = await request<{ data: { id: string } }>(main, 'GET', '/auth/me', { token: fx.adminToken });
    const adminId = expectEnvelope(me).data.id;
    // 批量删除同样 SELF 检查先行：对含 admin 本人 id 的列表命中 400
    const protectedDel = await request(main, 'DELETE', '/users', { token: fx.adminToken, query: { ids: adminId } });
    expectError(protectedDel, 400, 'SELF_OPERATION_FORBIDDEN');
  });

  it('usersDelete 软删 + 404', async () => {
    const fx = await fixture(target);
    const user = await createDisposableUser(fx, [fx.viewerRoleId]);
    const del = await request(main, 'DELETE', `/users/${user.id}`, { token: fx.adminToken });
    hit(target, 'usersDelete');
    const env = expectEnvelope(del);
    expect(env.data).toBeNull();
    const again = await request(main, 'DELETE', `/users/${user.id}`, { token: fx.adminToken });
    expectError(again, 404, 'USER_NOT_FOUND');
  });

  it('usersResetPassword：成功 + 令牌失效 + 保护码', async () => {
    const fx = await fixture(target);
    const user = await createDisposableUser(fx, [fx.viewerRoleId]);
    const userLogin = await request<{ data: { accessToken: string } }>(main, 'POST', '/auth/login', {
      body: { username: user.username, password: user.password },
    });
    const oldToken = expectEnvelope(userLogin).data.accessToken;

    const reset = await request(main, 'POST', `/users/${user.id}/reset-password`, {
      token: fx.adminToken,
      body: { newPassword: 'ResetPass1A' },
    });
    hit(target, 'usersResetPassword');
    expectEnvelope(reset);

    // 令牌版本联动：旧 accessToken 立即失效
    const stale = await request(main, 'GET', '/auth/me', { token: oldToken });
    expectError(stale, 401, 'UNAUTHORIZED');
    const reLogin = await request(main, 'POST', '/auth/login', {
      body: { username: user.username, password: 'ResetPass1A' },
    });
    expectEnvelope(reLogin);

    const selfOp = await request(main, 'POST', `/users/${fx.viewerUserId}/reset-password`, {
      token: fx.viewerToken,
      body: { newPassword: 'ResetPass1A' },
    });
    // viewer 无 RESET_PASSWORD 位 → 403；本人口径为 400 SELF_OPERATION_FORBIDDEN（管理员视角）
    expect([403, 400]).toContain(selfOp.status);

    const me = await request<{ data: { id: string } }>(main, 'GET', '/auth/me', { token: fx.adminToken });
    const adminId = expectEnvelope(me).data.id;
    // 同上：SELF 先行，admin 对本人重置密码命中 400
    const protect = await request(main, 'POST', `/users/${adminId}/reset-password`, {
      token: fx.adminToken,
      body: { newPassword: 'ResetPass1A' },
    });
    expectError(protect, 400, 'SELF_OPERATION_FORBIDDEN');
  });

  it('usersUpdateStatus：停用 → 旧令牌失效 + 登出拦截 → 启用恢复', async () => {
    const fx = await fixture(target);
    const user = await createDisposableUser(fx, [fx.viewerRoleId]);
    const login = await request<{ data: { accessToken: string } }>(main, 'POST', '/auth/login', {
      body: { username: user.username, password: user.password },
    });
    const token = expectEnvelope(login).data.accessToken;

    const disable = await request<{ data: { status: string } }>(main, 'PUT', `/users/${user.id}/status`, {
      token: fx.adminToken,
      body: { status: 'disabled' },
    });
    hit(target, 'usersUpdateStatus');
    const env = expectEnvelope(disable);
    // 同上：status 写操作响应为公开视图（§8.1 已修）
    expectSchema('User', env.data);
    expect(env.data.status).toBe('disabled');

    const stale = await request(main, 'GET', '/auth/me', { token });
    expectError(stale, 401, 'UNAUTHORIZED');
    const loginDenied = await request(main, 'POST', '/auth/login', {
      body: { username: user.username, password: user.password },
    });
    expectError(loginDenied, 401, 'USER_DISABLED');

    const enable = await request(main, 'PUT', `/users/${user.id}/status`, {
      token: fx.adminToken,
      body: { status: 'active' },
    });
    expectEnvelope(enable);
    const reLogin = await request(main, 'POST', '/auth/login', {
      body: { username: user.username, password: user.password },
    });
    expectEnvelope(reLogin);
  });
});
