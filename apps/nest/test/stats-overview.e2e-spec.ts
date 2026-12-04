import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { pool } from '@/db/client';
import { api, closeTestApp, createTestApp, login, type TestApp } from './setup/test-app';

const UTC8_OFFSET_MS = 8 * 60 * 60 * 1000;

describe('stats overview boundary e2e', () => {
  let app: TestApp;
  let token: string;
  const logId = `stats_boundary_${process.pid}`;

  beforeAll(async () => {
    app = await createTestApp();
    token = (await login(app, 'admin', 'admin123')).accessToken;
  });

  afterAll(async () => {
    await pool.query('delete from logs where id = $1', [logId]);
    await closeTestApp(app);
  });

  it('UTC+8 零点登录只计入今天，不计入昨天', async () => {
    const before = await api(app, 'GET', '/stats/overview', { token });
    expect(before.status).toBe(200);
    const beforeData = (before.body as { data: Awaited<ReturnType<import('@/modules/stats/stats.service').StatsService['overview']>> }).data;

    const today = new Date(Date.now() + UTC8_OFFSET_MS).toISOString().slice(0, 10);
    const todayStart = new Date(
      Date.parse(`${today}T00:00:00Z`) - UTC8_OFFSET_MS,
    );
    await pool.query(
      `insert into logs (id, type, action, created_at) values ($1, 'login', 'stats_boundary', $2)`,
      [logId, todayStart],
    );

    const after = await api(app, 'GET', '/stats/overview', { token });
    expect(after.status).toBe(200);
    const afterData = (after.body as { data: typeof beforeData }).data;

    expect(afterData.kpis.loginsToday).toBe(beforeData.kpis.loginsToday + 1);
    expect(afterData.kpis.loginsYesterday).toBe(beforeData.kpis.loginsYesterday);
    expect(afterData.kpis.loginsDailyNew.at(-1)?.count).toBe(
      beforeData.kpis.loginsDailyNew.at(-1)!.count + 1,
    );
    expect(afterData.loginTrend.at(-1)?.count).toBe(
      beforeData.loginTrend.at(-1)!.count + 1,
    );
  });
});
