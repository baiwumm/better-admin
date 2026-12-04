import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { api, closeTestApp, createTestApp, login, type TestApp } from './setup/test-app';

describe('logs batch delete limit e2e', () => {
  let app: TestApp;
  let token: string;

  beforeAll(async () => {
    app = await createTestApp();
    token = (await login(app, 'admin', 'admin123')).accessToken;
  });

  afterAll(async () => {
    await closeTestApp(app);
  });

  it('超过 200 个 ID 返回 400 VALIDATION_ERROR', async () => {
    const ids = Array.from({ length: 201 }, (_, index) => `missing-${index}`).join(',');
    const response = await api(app, 'DELETE', `/logs?ids=${ids}`, { token });

    expect(response.status).toBe(400);
    expect((response.body as { code: string }).code).toBe('VALIDATION_ERROR');
  });

  it('200 个 ID 仍进入原有无效 ID 校验', async () => {
    const ids = Array.from({ length: 200 }, (_, index) => `missing-${index}`).join(',');
    const response = await api(app, 'DELETE', `/logs?ids=${ids}`, { token });

    expect(response.status).toBe(400);
    expect((response.body as { code: string }).code).toBe('INVALID_OPERATION');
  });
});
