import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool } from '@/db/client';
import {
  ensureUserWithRoles,
  ensureViewerRole,
  TEST_PASSWORD,
} from './setup/fixtures';
import { api, closeTestApp, createTestApp, login, type TestApp } from './setup/test-app';

async function tokenVersion(userId: string): Promise<number> {
  const result = await pool.query<{ token_version: number }>(
    'select token_version from users where id = $1',
    [userId],
  );
  return result.rows[0].token_version;
}

async function waitForResetUpdate(): Promise<void> {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    const result = await pool.query<{ is_called: boolean }>(
      'select is_called from l17_reset_started_seq',
    );
    if (result.rows[0]?.is_called) return;
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  throw new Error('重置密码事务未进入 users UPDATE');
}

describe('tokenVersion 原子递增 e2e', () => {
  let app: TestApp;
  let adminToken: string;
  let viewerRoleId: string;

  beforeAll(async () => {
    app = await createTestApp();
    adminToken = (await login(app, 'admin', 'admin123')).accessToken;
    viewerRoleId = await ensureViewerRole();
  });

  afterAll(async () => {
    await closeTestApp(app);
  });

  it('重置密码后旧 accessToken 失效，新密码可登录', async () => {
    const username = 'e2e_l17_reset';
    const userId = await ensureUserWithRoles(username, [viewerRoleId]);
    const userToken = (await login(app, username, TEST_PASSWORD)).accessToken;
    const before = await tokenVersion(userId);

    const reset = await api(app, 'POST', `/users/${userId}/reset-password`, {
      token: adminToken,
      body: { newPassword: 'ResetPass456' },
    });
    expect(reset.status).toBe(200);
    expect(await tokenVersion(userId)).toBe(before + 1);

    const stale = await api(app, 'GET', '/auth/me', { token: userToken });
    expect(stale.status).toBe(401);
    expect((stale.body as { code: string }).code).toBe('UNAUTHORIZED');

    const relogin = await api(app, 'POST', '/auth/login', {
      body: { username, password: 'ResetPass456' },
    });
    expect(relogin.status).toBe(200);
  });

  it('停用后旧 accessToken 失效且不能登录，启用不额外递增', async () => {
    const username = 'e2e_l17_disable';
    const userId = await ensureUserWithRoles(username, [viewerRoleId]);
    const userToken = (await login(app, username, TEST_PASSWORD)).accessToken;
    const before = await tokenVersion(userId);

    const disable = await api(app, 'PUT', `/users/${userId}/status`, {
      token: adminToken,
      body: { status: 'disabled' },
    });
    expect(disable.status).toBe(200);
    expect(await tokenVersion(userId)).toBe(before + 1);

    const stale = await api(app, 'GET', '/auth/me', { token: userToken });
    expect(stale.status).toBe(401);

    const deniedLogin = await api(app, 'POST', '/auth/login', {
      body: { username, password: TEST_PASSWORD },
    });
    expect(deniedLogin.status).toBe(401);
    expect((deniedLogin.body as { code: string }).code).toBe('USER_DISABLED');

    const enable = await api(app, 'PUT', `/users/${userId}/status`, {
      token: adminToken,
      body: { status: 'active' },
    });
    expect(enable.status).toBe(200);
    expect(await tokenVersion(userId)).toBe(before + 1);
  });

  it('并发重置密码与停用同一用户时 tokenVersion 精确 +2', async () => {
    const username = 'e2e_l17_race';
    const userId = await ensureUserWithRoles(username, [viewerRoleId]);
    const before = await tokenVersion(userId);

    await pool.query('create sequence l17_reset_started_seq');
    await pool.query(`
      create or replace function l17_sleep_reset_password() returns trigger language plpgsql as $$
      begin
        if old.password_hash is distinct from new.password_hash then
          perform nextval('l17_reset_started_seq');
          perform pg_sleep(1);
        end if;
        return new;
      end
      $$
    `);
    await pool.query(`
      create trigger l17_sleep_reset_password
      before update on users
      for each row execute function l17_sleep_reset_password()
    `);

    try {
      const resetPromise = api(app, 'POST', `/users/${userId}/reset-password`, {
        token: adminToken,
        body: { newPassword: 'RacePass456' },
      });
      await waitForResetUpdate();

      const disable = await api(app, 'PUT', `/users/${userId}/status`, {
        token: adminToken,
        body: { status: 'disabled' },
      });
      const reset = await resetPromise;

      expect(reset.status).toBe(200);
      expect(disable.status).toBe(200);
      expect(await tokenVersion(userId)).toBe(before + 2);
    } finally {
      await pool.query('drop trigger if exists l17_sleep_reset_password on users');
      await pool.query('drop function if exists l17_sleep_reset_password()');
      await pool.query('drop sequence if exists l17_reset_started_seq');
    }
  });
});
