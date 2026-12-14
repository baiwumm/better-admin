/**
 * System + Auth 契约用例（CASE-PLAN §4 对应节）。
 * 主实例：健康探针、登录 / 登出 / 刷新 / me；
 * 守卫实例：demo-login、DEMO_READONLY、限流（R1/R2 仅 Nest，豁免 X5）。
 */
import { describe, expect, it } from 'vitest';
import { ADMIN_PASSWORD, ADMIN_USER, DEMO_ADMIN_USERNAME, DEMO_OTHER_USERNAME, DEMO_PASSWORD, TARGETS } from './helpers/env';
import { expectEnvelope, expectError, expectNoContent, request } from './helpers/http';
import { expectSchema } from './helpers/contract-schema';
import { hit } from './helpers/coverage';

describe.each(TARGETS)('[$name] System + Auth（主实例）', ({ name, main }) => {
  const target = { name, main, guard: '' };

  it('S1 getHealth 免鉴权 200 与信封结构（Next / Nuxt 按 X4 豁免，Java 按契约实现）', async () => {
    const res = await request(main, 'GET', '/health');
    hit(target, 'getHealth');
    if (name === 'next' || name === 'nuxt') {
      // X4：契约明示 Next / Nuxt 不做 /health 对等实现（Nest 保活专用，Java 端按契约实现）。
      // 核心判据是「确实没有实现」：响应不能是 JSON（更具体地说不能是契约信封）——
      // 实现了 /health 的端返回的一定是 application/json + { data }。
      // 未实现时的平台行为不同（实测 2026-12-13）：Next 返回 404 HTML 页；
      // Nuxt 的 SPA 兜底对未知 /api 路径返回 200 的应用外壳 HTML（不是 404）。
      const isJson = (res.headers.get('content-type') ?? '').includes('application/json');
      expect(isJson, `X4：${name} 的 /health 返回了 JSON，疑似已实现，应撤销豁免：${res.raw.slice(0, 200)}`).toBe(false);
      expect([200, 404], `X4：未实现 /health 时预期 404 HTML 或 200 应用外壳，实际 ${res.status}`).toContain(res.status);
      hit(target, 'getHealth'); // 显式标记为已按豁免处理
    } else {
      const env = expectEnvelope(res);
      // health 的 data 为内联结构（契约未外提命名 schema）：断言键与状态枚举
      expect(Object.keys(env.data as object)).toEqual(expect.arrayContaining(['status', 'uptimeSeconds', 'timestamp']));
      expect((env.data as { status: string }).status).toBe('ok');
    }
  });

  it('S1 authLogin 成功：双令牌 + AuthUser 结构 + 超管全量位', async () => {
    const res = await request(main, 'POST', '/auth/login', {
      body: { username: ADMIN_USER, password: ADMIN_PASSWORD },
    });
    hit(target, 'authLogin');
    const env = expectEnvelope(res);
    expectSchema('LoginResponse', env.data);
    expect(env.data.user.username).toBe(ADMIN_USER);
    expect(env.data.user.permissions).toBe('9223372036854775807');
    expect(typeof env.data.accessToken).toBe('string');
    expect(typeof env.data.refreshToken).toBe('string');
  });

  it('S2 authLogin 用户名 trim', async () => {
    const res = await request(main, 'POST', '/auth/login', {
      body: { username: `  ${ADMIN_USER}  `, password: ADMIN_PASSWORD },
    });
    hit(target, 'authLogin');
    expectEnvelope(res);
  });

  it('S3 authLogin 纯空用户名 400 VALIDATION_ERROR', async () => {
    const res = await request(main, 'POST', '/auth/login', { body: { username: '   ', password: ADMIN_PASSWORD } });
    hit(target, 'authLogin');
    expectError(res, 400, 'VALIDATION_ERROR');
  });

  it('S4 authLogin 错密码 401 INVALID_CREDENTIALS', async () => {
    const res = await request(main, 'POST', '/auth/login', { body: { username: ADMIN_USER, password: 'wrong-pass-1A' } });
    hit(target, 'authLogin');
    expectError(res, 401, 'INVALID_CREDENTIALS');
  });

  it('S1 authRefresh 轮换 + S2 重放 401 + S1 authMe', async () => {
    const login = await request<{ data: { accessToken: string; refreshToken: string } }>(main, 'POST', '/auth/login', {
      body: { username: ADMIN_USER, password: ADMIN_PASSWORD },
    });
    const { accessToken, refreshToken } = expectEnvelope(login).data;

    const rotated = await request<{ data: { accessToken: string; refreshToken: string } }>(main, 'POST', '/auth/refresh', {
      body: { refreshToken },
    });
    hit(target, 'authRefresh');
    const nextEnv = expectEnvelope(rotated);
    expectSchema('RefreshResponse', nextEnv.data);
    expect(nextEnv.data.refreshToken).not.toBe(refreshToken);

    const replay = await request(main, 'POST', '/auth/refresh', { body: { refreshToken } });
    hit(target, 'authRefresh');
    expectError(replay, 401, 'REFRESH_TOKEN_INVALID');

    const me = await request(main, 'GET', '/auth/me', { token: nextEnv.data.accessToken });
    hit(target, 'authMe');
    const meEnv = expectEnvelope(me);
    expectSchema('AuthUser', meEnv.data);
    expect(meEnv.data.username).toBe(ADMIN_USER);
  });

  it('S3 authRefresh 并发轮换仅一路成功', async () => {
    const login = await request<{ data: { refreshToken: string } }>(main, 'POST', '/auth/login', {
      body: { username: ADMIN_USER, password: ADMIN_PASSWORD },
    });
    const refreshToken = expectEnvelope(login).data.refreshToken;
    const results = await Promise.all(
      Array.from({ length: 6 }, () =>
        request(main, 'POST', '/auth/refresh', { body: { refreshToken } }),
      ),
    );
    hit(target, 'authRefresh');
    const ok = results.filter((r) => r.status === 200);
    const bad = results.filter((r) => r.status === 401);
    expect(ok).toHaveLength(1);
    expect(bad).toHaveLength(results.length - 1);
    for (const r of bad) expectError(r, 401, 'REFRESH_TOKEN_INVALID');
  });

  it('S1 authLogout 204 撤销本设备 + S3 未鉴权 401', async () => {
    const noAuth = await request(main, 'POST', '/auth/logout', {});
    hit(target, 'authLogout');
    expectError(noAuth, 401, 'UNAUTHORIZED');

    const login = await request<{ data: { accessToken: string; refreshToken: string } }>(main, 'POST', '/auth/login', {
      body: { username: ADMIN_USER, password: ADMIN_PASSWORD },
    });
    const { accessToken, refreshToken } = expectEnvelope(login).data;
    const logout = await request(main, 'POST', '/auth/logout', {
      token: accessToken,
      body: { refreshToken },
    });
    hit(target, 'authLogout');
    expectNoContent(logout);

    const refresh = await request(main, 'POST', '/auth/refresh', { body: { refreshToken } });
    expectError(refresh, 401, 'REFRESH_TOKEN_INVALID');
  });

  it('S2 authMe 未鉴权 401 + 伪造令牌 401', async () => {
    const missing = await request(main, 'GET', '/auth/me');
    hit(target, 'authMe');
    expectError(missing, 401, 'UNAUTHORIZED');
    const forged = await request(main, 'GET', '/auth/me', { token: 'forged.token.value' });
    expectError(forged, 401);
  });
});

describe.each(TARGETS.filter((t) => t.name === 'nest' || t.name === 'java'))(
  '[$name] Auth 限流（守卫实例，豁免 X5）',
  ({ name, guard }) => {
  it('R1 login 超阈值 429 TOO_MANY_REQUESTS；R2 refresh 阈值更宽（连发不触发 429）', async () => {
    const target = { name, main: '', guard };
    const attempts = Array.from({ length: 24 }, () =>
      request(guard, 'POST', '/auth/login', { body: { username: ADMIN_USER, password: 'wrong-pass-1A' } }),
    );
    const loginResults = await Promise.all(attempts);
    hit(target, 'authLogin');
    // 阈值内透出业务 401，超阈值 429：两者都应出现且各响应结构合法
    for (const r of loginResults) {
      expect([401, 429]).toContain(r.status);
      if (r.status === 429) expectError(r, 429, 'TOO_MANY_REQUESTS');
    }
    expect(loginResults.some((r) => r.status === 429)).toBe(true);

    // refresh 阈值宽于 login（60 vs 20）：25 次失败刷新应全部业务 401 而非 429
    const refreshResults = await Promise.all(
      Array.from({ length: 25 }, () => request(guard, 'POST', '/auth/refresh', { body: { refreshToken: 'invalid-token' } })),
    );
    hit(target, 'authRefresh');
    for (const r of refreshResults) expect(r.status).toBe(401);
  });
});

describe.each(TARGETS)('[$name] 演示模式（守卫实例）', ({ name, guard }) => {
  const target = { name, main: '', guard };

  it('D4 DEMO_READONLY：未登录写请求 403（先于鉴权）；读请求不受限', async () => {
    const write = await request(guard, 'POST', '/roles', { body: { name: 'x', code: 'x_demo_guard', enabled: true } });
    hit(target, 'rolesCreate');
    expectError(write, 403, 'DEMO_READONLY');
    const read = await request(guard, 'GET', '/auth/me');
    expect(read.status).toBe(401); // 读不受守卫拦截，正常走鉴权
  });

  it('D1（主实例口径镜像）guard 上 demo-login 开放：kind=admin 命中演示池且永不命中超管', async () => {
    const res = await request<{ data: { user: { username: string; roles: string[]; permissions: string } } }>(
      guard,
      'POST',
      '/auth/demo-login',
      { body: { kind: 'admin' } },
    );
    hit(target, 'authDemoLogin');
    const env = expectEnvelope(res);
    expectSchema('LoginResponse', env.data);
    // admin 池 = sys_admin 演示角色下的用户（不钉死具体用户名：池随库内容变化）；
    // super_admin 永不进池，权限位必非全量
    expect(env.data.user.roles).toContain('sys_admin');
    expect(env.data.user.roles).not.toContain('super_admin');
    expect(env.data.user.permissions).not.toBe('9223372036854775807');
  });

  it('D3 kind=random 永不命中超管（稀疏库下轮询至命中一次）', async () => {
    // random 池语义 = 先随机一个启用角色（排除 super_admin / sys_admin），再取该角色下
    // 的活跃用户——测试库里大量角色无用户，单次调用可能 404 DEMO_USER_NOT_AVAILABLE。
    // 轮询最多 20 次直到命中 200，再断言池语义；始终未命中视为环境不足直接失败
    //（不允许静默跳过，「永不命中超管」是硬口径）。
    let success: { user: { username: string; roles: string[]; permissions: string } } | null = null;
    for (let i = 0; i < 20 && !success; i += 1) {
      const res = await request<{ data: { user: { username: string; roles: string[]; permissions: string } } }>(
        guard,
        'POST',
        '/auth/demo-login',
        { body: { kind: 'random' } },
      );
      hit(target, 'authDemoLogin');
      if (res.status === 200 && res.json) {
        success = (res.json as { data: { user: { username: string; roles: string[]; permissions: string } } }).data;
      } else {
        expectError(res, 404, 'DEMO_USER_NOT_AVAILABLE');
      }
    }
    expect(success, 'random 池在 20 次尝试内始终为空（检查演示池种子）').not.toBeNull();
    expectSchema('LoginResponse', success!);
    expect(success!.user.roles).not.toContain('super_admin');
    expect(success!.user.permissions).not.toBe('9223372036854775807');
  });
});
