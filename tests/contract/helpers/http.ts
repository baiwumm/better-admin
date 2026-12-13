/**
 * 黑盒 HTTP 助手：给定 base URL 即可驱动任意实现（计划 §4 A2「框架无关」的落点）。
 * 断言口径见 CASE-PLAN §0：先验 JSON，再按契约校验结构，校验类错误只断言状态码与 code。
 */
import { expect } from 'vitest';

export interface ApiResponse<T = unknown> {
  status: number;
  /** content-type 为 JSON 时解析后的响应体；非 JSON（HTML 错误页等）为 undefined */
  json: T | undefined;
  headers: Headers;
  raw: string;
}

/** 失败诊断：把响应体（截断）带进断言消息，CI 一轮即可定位 */
function describeRes(res: ApiResponse): string {
  const body = res.raw.length > 600 ? `${res.raw.slice(0, 600)}…` : res.raw;
  return `status=${res.status} body=${body}`;
}

export function isJsonResponse(res: Response): boolean {
  return (res.headers.get('content-type') ?? '').includes('application/json');
}

export async function request<T = unknown>(
  base: string,
  method: 'GET' | 'POST' | 'PUT' | 'DELETE' | 'PATCH',
  path: string,
  opts: { token?: string; body?: unknown; query?: Record<string, string> } = {},
): Promise<ApiResponse<T>> {
  const url = new URL(base + path);
  for (const [k, v] of Object.entries(opts.query ?? {})) url.searchParams.set(k, v);
  const headers: Record<string, string> = {};
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  let payload: BodyInit | undefined;
  if (opts.body instanceof FormData) {
    payload = opts.body;
  } else if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(opts.body);
  }
  const res = await fetch(url, { method, headers, body: payload, redirect: 'manual' });
  const raw = await res.text();
  const json = isJsonResponse(res) && raw.length > 0 ? (JSON.parse(raw) as T) : undefined;
  return { status: res.status, json, headers: res.headers, raw };
}

export interface Envelope<T = unknown> {
  data: T;
  pagination?: { page: number; pageSize: number; total: number };
  code?: string;
  message?: string;
}

/** 断言响应是 JSON 且状态码正确，返回信封（CASE-PLAN §0 第 1 条） */
export function expectEnvelope<T>(res: ApiResponse<Envelope<T>>, expectedStatus = 200): Envelope<T> {
  expect(res.headers.get('content-type'), `content-type 非 JSON：${describeRes(res)}`).toContain('application/json');
  expect(res.status, describeRes(res)).toBe(expectedStatus);
  expect(res.json, describeRes(res)).toBeDefined();
  expect(res.json, describeRes(res)).toHaveProperty('data');
  return res.json as Envelope<T>;
}

/** 断言 204 无内容 */
export function expectNoContent(res: ApiResponse): void {
  expect(res.status, describeRes(res)).toBe(204);
}

/** 断言错误响应的状态码与 code（CASE-PLAN §0 第 3 条：不断言 message 文案） */
export function expectError(res: ApiResponse<Envelope>, expectedStatus: number, expectedCode?: string): void {
  expect(res.headers.get('content-type'), `content-type 非 JSON：${describeRes(res)}`).toContain('application/json');
  expect(res.status, describeRes(res)).toBe(expectedStatus);
  expect(res.json, describeRes(res)).toBeDefined();
  if (expectedCode) {
    expect((res.json as Envelope)?.code, describeRes(res)).toBe(expectedCode);
  }
}

/** 断言信封是分页列表形状 */
export function expectList<T>(res: ApiResponse<Envelope<T[]>>): { items: T[]; pagination: NonNullable<Envelope<T[]>['pagination']> } {
  const env = expectEnvelope(res);
  expect(Array.isArray(env.data), describeRes(res)).toBe(true);
  expect(env.pagination, `pagination 缺失：${describeRes(res)}`).toBeDefined();
  expect(typeof env.pagination?.page).toBe('number');
  expect(typeof env.pagination?.pageSize).toBe('number');
  expect(typeof env.pagination?.total).toBe('number');
  return { items: env.data as T[], pagination: env.pagination! };
}
