import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { api, closeTestApp, createTestApp, login, type TestApp } from './setup/test-app';

describe('角色 description 更新语义 e2e', () => {
  let app: TestApp;
  let adminToken: string;
  let roleId: string;

  beforeAll(async () => {
    app = await createTestApp();
    adminToken = (await login(app, 'admin', 'admin123')).accessToken;
    const created = await api(app, 'POST', '/roles', {
      token: adminToken,
      body: {
        name: 'E2E 描述清空角色',
        code: 'e2e_role_description',
        description: '初始描述',
      },
    });
    expect(created.status).toBe(200);
    roleId = (created.body as { data: { id: string } }).data.id;
  });

  afterAll(async () => {
    await closeTestApp(app);
  });

  it('description: null 可清空，缺省时保留旧值', async () => {
    const cleared = await api(app, 'PUT', `/roles/${roleId}`, {
      token: adminToken,
      body: { description: null },
    });
    expect(cleared.status).toBe(200);
    expect((cleared.body as { data: { description: string | null } }).data.description).toBeNull();

    const preserved = await api(app, 'PUT', `/roles/${roleId}`, {
      token: adminToken,
      body: { name: 'E2E 描述清空角色' },
    });
    expect(preserved.status).toBe(200);
    expect((preserved.body as { data: { description: string | null } }).data.description).toBeNull();

    const detail = await api(app, 'GET', `/roles/${roleId}`, { token: adminToken });
    expect(detail.status).toBe(200);
    expect((detail.body as { data: { description: string | null } }).data.description).toBeNull();
  });
});
