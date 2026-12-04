import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { pool } from '@/db/client';
import { api, closeTestApp, createTestApp, type TestApp } from './setup/test-app';

async function countErrorLogs(path: string): Promise<number> {
  const { rows } = await pool.query(
    `select count(*)::int as count from logs where detail->>'path' = $1`,
    [`/api${path}`],
  );

  return rows[0].count as number;
}

describe('error log filtering e2e', () => {
  let app: TestApp;

  beforeAll(async () => {
    app = await createTestApp();
  });

  afterAll(async () => {
    await closeTestApp(app);
  });

  it('未携带 Authorization 的 401 不写 error 日志', async () => {
    const path = `/users?m5=${process.pid}`;
    const response = await api(app, 'GET', path);
    expect(response.status).toBe(401);
    expect((response.body as { code: string }).code).toBe('UNAUTHORIZED');

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(await countErrorLogs(path)).toBe(0);
  });

  it('携带无效 Authorization 的 401 仍写 error 日志', async () => {
    const path = `/auth/me?m5=${process.pid}`;
    const response = await api(app, 'GET', path, { token: 'not-a-real-jwt' });
    expect(response.status).toBe(401);
    expect((response.body as { code: string }).code).toBe('UNAUTHORIZED');

    await vi.waitFor(async () => {
      expect(await countErrorLogs(path)).toBe(1);
    });
  });
});
