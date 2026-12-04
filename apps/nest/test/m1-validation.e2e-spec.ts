import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { api, closeTestApp, createTestApp, login, type TestApp } from './setup/test-app';
import { TEST_ADMIN_PASSWORD, TEST_PASSWORD } from './setup/fixtures';

describe('M-1 入参校验口径对齐', () => {
  let app: TestApp;
  let token: string;
  let adminId: string;
  const stamp = `${process.pid}_${Date.now()}`;

  beforeAll(async () => {
    app = await createTestApp();
    const session = await login(app, 'admin', TEST_ADMIN_PASSWORD);
    token = session.accessToken;
    adminId = session.user.id;
  });

  afterAll(async () => {
    await closeTestApp(app);
  });

  it('用户 status / employeeNo / gender 非法值返回 400', async () => {
    const base = {
      username: `m1_status_${stamp}`,
      email: `m1_status_${stamp}@e2e.test`,
      password: TEST_PASSWORD,
      displayName: 'M1 Status',
    };
    const invalidStatus = await api(app, 'POST', '/users', {
      token,
      body: { ...base, status: 'unknown' },
    });
    const longEmployeeNo = await api(app, 'POST', '/users', {
      token,
      body: { ...base, username: `${base.username}_no`, email: `no_${base.email}`, employeeNo: 'x'.repeat(51) },
    });
    const emptyGender = await api(app, 'PUT', `/users/${adminId}`, {
      token,
      body: { gender: '' },
    });

    for (const response of [invalidStatus, longEmployeeNo, emptyGender]) {
      expect(response.status).toBe(400);
      expect((response.body as { code: string }).code).toBe('VALIDATION_ERROR');
    }
  });

  it('角色与菜单 sort 只接受非负整数', async () => {
    const responses = [
      await api(app, 'POST', '/roles', {
        token,
        body: { name: `M1 Role ${stamp}`, code: `m1_role_${stamp}`, sort: -1 },
      }),
      await api(app, 'PUT', '/roles/missing', { token, body: { sort: 1.5 } }),
      await api(app, 'POST', '/menus', {
        token,
        body: { label: `M1 Menu ${stamp}`, icon: 'menu', sort: -1 },
      }),
      await api(app, 'PUT', '/menus/missing', { token, body: { sort: 1.5 } }),
    ];

    for (const response of responses) {
      expect(response.status).toBe(400);
      expect((response.body as { code: string }).code).toBe('VALIDATION_ERROR');
    }
  });

  it('菜单 label / icon 与字典项 value 显式空串返回 400', async () => {
    const responses = [
      await api(app, 'PUT', '/menus/missing', { token, body: { label: '' } }),
      await api(app, 'PUT', '/menus/missing', { token, body: { icon: '' } }),
      await api(app, 'PUT', '/dict/items/missing', { token, body: { value: '' } }),
    ];

    for (const response of responses) {
      expect(response.status).toBe(400);
      expect((response.body as { code: string }).code).toBe('VALIDATION_ERROR');
    }
  });

  it('组织 code / parentId 显式空串返回 400，null 仍可进入业务校验', async () => {
    const invalid = [
      await api(app, 'POST', '/org/depts', { token, body: { name: 'M1 Dept', code: '' } }),
      await api(app, 'POST', '/org/depts', { token, body: { name: 'M1 Dept', parentId: '' } }),
      await api(app, 'PUT', '/org/depts/missing', { token, body: { code: '' } }),
      await api(app, 'PUT', '/org/depts/missing', { token, body: { parentId: '' } }),
    ];
    for (const response of invalid) {
      expect(response.status).toBe(400);
      expect((response.body as { code: string }).code).toBe('VALIDATION_ERROR');
    }

    const nullParent = await api(app, 'PUT', '/org/depts/missing', {
      token,
      body: { parentId: null },
    });
    expect(nullParent.status).toBe(404);
  });

  it('查询参数枚举非法值返回 400', async () => {
    const paths = [
      '/notices?status=unknown',
      '/logs?type=unknown',
      '/notices/mine?readStatus=unknown',
      '/org/directory?employmentStatus=unknown',
      '/notifications?unreadOnly=unknown',
    ];
    for (const path of paths) {
      const response = await api(app, 'GET', path, { token });
      expect(response.status, path).toBe(400);
      expect((response.body as { code: string }).code).toBe('VALIDATION_ERROR');
    }
  });

  it('搜索词首尾空格在 Nest 侧先 trim', async () => {
    const roles = await api(app, 'GET', '/roles?search=%20admin%20', { token });
    const users = await api(app, 'GET', '/users?search=%20admin%20', { token });

    expect(roles.status).toBe(200);
    expect(users.status).toBe(200);
    expect((roles.body as { data: Array<{ code: string }> }).data).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'admin' })]),
    );
    expect((users.body as { data: Array<{ username: string }> }).data).toEqual(
      expect.arrayContaining([expect.objectContaining({ username: 'admin' })]),
    );
  });
});
