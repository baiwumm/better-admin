/**
 * 夹具：一律经 API 构造（CASE-PLAN §3），按目标缓存。
 * 唯一例外是演示池（CI setup 脚本以种子级 SQL 写入，API 无法构造演示角色，
 * 与 Nest e2e demo spec 的直写口径一致）。
 */
import { expect } from 'vitest';
import type { ContractTarget } from './env';
import { ADMIN_PASSWORD, ADMIN_USER, DEMO_ADMIN_USERNAME } from './env';
import { expectEnvelope, expectList, request } from './http';
import { hit } from './coverage';

export interface TargetFixture {
  target: ContractTarget;
  adminToken: string;
  /** 受限角色（仅 SEARCH 位）与其用户 */
  viewerRoleId: string;
  viewerUserId: string;
  viewerUsername: string;
  viewerToken: string;
  /** 业务夹具 id */
  deptId: string;
  postId: string;
  /** 受保护操作用的可弃置用户 */
  disposableViewerIds: string[];
}

const cache = new Map<string, TargetFixture>();

let userSeq = 0;
function stampSuffix(): string {
  userSeq += 1;
  return `${Date.now().toString(36)}${userSeq}`;
}
function uniqueUsername(prefix: string): string {
  return `${prefix}_c${stampSuffix()}`;
}

export const VIEWER_PASSWORD = 'Viewer123';

export async function fixture(target: ContractTarget): Promise<TargetFixture> {
  const existing = cache.get(target.name);
  if (existing) return existing;

  // 1) 管理员登录（authLogin）
  const loginRes = await request<{ data: { accessToken: string; user: { permissions: string } } }>(
    target.main,
    'POST',
    '/auth/login',
    { body: { username: ADMIN_USER, password: ADMIN_PASSWORD } },
  );
  const loginEnv = expectEnvelope(loginRes);
  const adminToken = loginEnv.data.accessToken;
  hit(target, 'authLogin');

  // 2) 受限角色：仅 SEARCH 位授到「用户管理」菜单（rolesCreate + rolesUpdateMenus）
  const roleRes = await request<{ data: { id: string } }>(target.main, 'POST', '/roles', {
    token: adminToken,
    body: { name: `契约受限角色_${stampSuffix()}`, code: uniqueUsername('ctr_role'), description: null, enabled: true, sort: 0 },
  });
  const roleId = expectEnvelope(roleRes).data.id;
  hit(target, 'rolesCreate');

  const menusRes = await request<{ data: Array<{ id: string; label: string; i18nKey?: string | null; permissions: string; children?: unknown }> }>(
    target.main,
    'GET',
    '/menus/tree',
    { token: adminToken },
  );
  hit(target, 'menusManageTree');
  const menus = expectEnvelope(menusRes).data;
  const flatMenus: Array<(typeof menus)[number]> = [];
  const walkMenus = (nodes: Array<(typeof menus)[number]>): void => {
    for (const node of nodes) {
      flatMenus.push(node);
      if (Array.isArray(node.children)) {
        walkMenus(node.children as Array<(typeof menus)[number]>);
      }
    }
  };
  walkMenus(menus);
  const usersMenu = flatMenus.find((m) => m.i18nKey === 'menu.users');

  if (!usersMenu) throw new Error('[fixtures] 未找到 menu.users 菜单');

  const grantRes = await request(target.main, 'PUT', `/roles/${roleId}/menus`, {
    token: adminToken,
    body: { menus: [{ menuId: usersMenu.id, permissions: '1' }] },
  });
  expectEnvelope(grantRes);
  hit(target, 'rolesUpdateMenus');

  // 3) 受限用户挂该角色（usersCreate）并登录
  const viewerUsername = uniqueUsername('ctr_viewer');
  const createRes = await request<{ data: { id: string } }>(target.main, 'POST', '/users', {
    token: adminToken,
    body: { username: viewerUsername, email: `${viewerUsername}@contract.test`, password: VIEWER_PASSWORD, displayName: '契约受限用户', roleIds: [roleId] },
  });
  const viewerUserId = expectEnvelope(createRes).data.id;
  hit(target, 'usersCreate');

  const viewerLoginRes = await request<{ data: { accessToken: string } }>(target.main, 'POST', '/auth/login', {
    body: { username: viewerUsername, password: VIEWER_PASSWORD },
  });
  const viewerToken = expectEnvelope(viewerLoginRes).data.accessToken;

  // 4) 组织与岗位夹具（deptsCreate / postsCreate）
  const deptRes = await request<{ data: { id: string } }>(target.main, 'POST', '/org/depts', {
    token: adminToken,
    body: { name: uniqueUsername('契约组织'), parentId: null },
  });
  const deptId = expectEnvelope(deptRes).data.id;
  hit(target, 'deptsCreate');

  const postRes = await request<{ data: { id: string } }>(target.main, 'POST', '/org/posts', {
    token: adminToken,
    body: { name: uniqueUsername('契约岗位'), deptId, category: 'professional' },
  });
  const postId = expectEnvelope(postRes).data.id;
  hit(target, 'postsCreate');

  const fx: TargetFixture = {
    target,
    adminToken,
    viewerRoleId: roleId,
    viewerUserId,
    viewerUsername,
    viewerToken,
    deptId,
    postId,
    disposableViewerIds: [],
  };
  cache.set(target.name, fx);
  return fx;
}

/** 创建一个绑定指定角色的弃置用户（供软删 / 保护类用例） */
export async function createDisposableUser(fx: TargetFixture, roleIds: string[]): Promise<{ id: string; username: string; password: string }> {
  const username = uniqueUsername('ctr_user');
  const password = 'Disposable1';
  const res = await request<{ data: { id: string } }>(fx.target.main, 'POST', '/users', {
    token: fx.adminToken,
    body: { username, email: `${username}@contract.test`, password, displayName: '契约弃置用户', roleIds },
  });
  const id = expectEnvelope(res).data.id;
  fx.disposableViewerIds.push(id);
  return { id, username, password };
}

/** 快捷登录守卫实例演示管理员（demo-login kind=admin） */
export async function demoAdminLogin(target: ContractTarget): Promise<{ token: string; roles: string[] }> {
  const res = await request<{ data: { accessToken: string; user: { roles: string[] } } }>(target.guard, 'POST', '/auth/demo-login', {
    body: { kind: 'admin' },
  });
  const env = expectEnvelope(res);
  return { token: env.data.accessToken, roles: env.data.user.roles };
}

/** 供断言参考：演示管理员用户名（来自 env 约定） */
export const demoAdminName = DEMO_ADMIN_USERNAME;
