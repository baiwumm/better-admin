import { ValidationPipe, type INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import { AppModule } from '@/app.module';
import { applySecurityHeaders } from '@/common/security-headers';

export interface TestApp {
  app: INestApplication;
  baseUrl: string;
}

export interface ApiResult<T = Record<string, unknown>> {
  status: number;
  body: T | null;
}

/**
 * 起真实 AppModule 的 HTTP 实例（随机端口）。
 *
 * 全局配置与 src/main.ts 保持同步（全局前缀 /api + 全局 ValidationPipe 同参数）——
 * Test 模块不经过 main.ts 的 bootstrap，二者任一变更须同步另一处。
 * CORS / Swagger 文档不影响行为断言，不起。
 */
function isForbiddenPortError(error: unknown): boolean {
  const code = (error as { code?: string } | null)?.code;
  const message = error instanceof Error ? error.message : String(error);

  return code === 'ERR_SOCKET_BAD_PORT' || /bad port/i.test(message);
}

/** 随机端口偶尔命中 Fetch 规范禁止端口；命中后换端口重试。 */
async function listenWithRetry(app: INestApplication): Promise<void> {
  for (let attempt = 1; attempt <= 5; attempt += 1) {
    try {
      await app.listen(0);
      return;
    } catch (error) {
      if (!isForbiddenPortError(error) || attempt === 5) throw error;
    }
  }
}

export async function createTestApp(): Promise<TestApp> {
  // e2e 默认关闭 auth 限流（契约 v1.14.1）：登录类用例（含失败重试）可能超过阈值
  // 被 429 打断；限流自身的用例（throttler.e2e-spec.ts）在装配前显式置 'true' 覆盖
  process.env.THROTTLE_ENABLED ??= 'false';
  const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
  // logger 保留 error/warn 级：500 等未捕获异常的堆栈直接落到测试输出，便于定位
  const app = moduleRef.createNestApplication({ logger: ['error', 'warn'] });
  // AppModule 使用 Express 适配器（与 main.ts 运行时同一实例类型）；泛型
  // createNestApplication 只声明 INestApplication，这里收窄以匹配形参类型。
  applySecurityHeaders(app as NestExpressApplication);
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  await app.init();
  await listenWithRetry(app);
  return { app, baseUrl: await app.getUrl() };
}

export async function closeTestApp({ app }: TestApp): Promise<void> {
  await app.close();
}

/**
 * 极薄 fetch 助手：自动拼 /api 前缀与 Bearer 头。
 * 响应结构基线（断言依赖）：成功体为 { data }（列表另带 pagination），
 * 错误体为顶层 { code, message }，204 空体 body 为 null。
 */
export async function api(
  { baseUrl }: TestApp,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH',
  path: string,
  opts: { token?: string; body?: unknown } = {},
): Promise<ApiResult> {
  const headers: Record<string, string> = {};
  if (opts.token) headers.authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(`${baseUrl}/api${path}`, {
    method,
    headers,
    body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
  });
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

export interface LoginSession {
  accessToken: string;
  refreshToken: string;
  user: { id: string; username: string; permissions: string };
}

/** 登录并拆包 { data }；非 200 直接抛错（前置步骤失败不应表现为下游断言失败）。 */
export async function login(
  app: TestApp,
  username: string,
  password: string,
): Promise<LoginSession> {
  const res = await api(app, 'POST', '/auth/login', { body: { username, password } });
  if (res.status !== 200) {
    throw new Error(`[e2e] 登录失败 ${username}: ${res.status} ${JSON.stringify(res.body)}`);
  }
  return (res.body as { data: LoginSession }).data;
}
