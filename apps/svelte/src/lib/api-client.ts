import type { ApiListEnvelope, ListQueryParams } from '#lib/api-types.js';

import { getErrorMessage } from '#lib/i18n/index.js';
import { ENV } from '#lib/env.js';
import { progressStart, progressStop } from '#lib/progress.svelte.js';
import { createRequestSignal } from '#lib/request-signal.js';

/**
 * 统一 API 客户端（fetch 封装，对齐 React 端 src/lib/api-client.ts 行为）。
 *
 * 职责：
 * - 自动附带 `Authorization: Bearer <accessToken>`（从 auth-store 快照读取）。
 * - 解析后端统一响应信封 `{ data }` / `{ data, pagination }`；
 *   错误响应 `{ code, message }` 抛出 ApiClientError。
 * - 遇到 401（accessToken 过期）：触发 refresh 流程（POST /auth/refresh，
 *   refreshToken 放 body），刷新成功后用新 token 重试原请求一次。
 * - refresh 并发去重：多个请求同时 401 时，只发一次 refresh，其余共享同一 Promise。
 * - refresh 失败（refreshToken 也过期）：清空本地会话并跳转登录页。
 */

/** 从 auth-store 暴露的最小读写接口（避免循环 import）。 */
export interface AuthSnapshot {
	accessToken: string | null;
	refreshToken: string | null;
	setTokens: (tokens: { accessToken: string; refreshToken?: string | null }) => void;
	clearSession: () => void;
}

let authSnapshot: AuthSnapshot | null = null;

/** 由 auth-store 初始化时注入，供 api-client 读写 token。 */
export function bindAuthSnapshot(snapshot: AuthSnapshot) {
	authSnapshot = snapshot;
}

/** 后端错误响应结构。 */
export interface ApiErrorBody {
	code?: string;
	message?: string;
}

/** 统一抛出的 API 错误（携带 HTTP 状态与后端 code/message）。 */
export class ApiClientError extends Error {
	status: number;
	code?: string;

	constructor(status: number, code: string | undefined, message: string) {
		super(message);
		this.name = 'ApiClientError';
		this.status = status;
		this.code = code;
	}
}

/** 读取并解析响应体；非 JSON 响应统一归一为 ApiClientError。 */
async function readJsonResponse(response: Response): Promise<unknown> {
	try {
		const text = await response.text();

		return text ? (JSON.parse(text) as unknown) : null;
	} catch {
		if (!response.ok) {
			throw new ApiClientError(
				response.status,
				undefined,
				getErrorMessage('errors.api.requestFailed', `请求失败（${response.status}）`, {
					status: response.status
				})
			);
		}

		throw new ApiClientError(
			502,
			'BAD_ENVELOPE',
			getErrorMessage('errors.api.badEnvelope', '服务响应格式异常，请稍后重试')
		);
	}
}

/** 当前是否处于「未登录/会话失效」状态（用于避免重复跳转）。 */
let redirectingToSignIn = false;

function redirectToSignIn() {
	if (redirectingToSignIn) return;
	redirectingToSignIn = true;
	// 整页跳转登录页（清空 SPA 内存态更干净）
	window.location.assign('/sign-in');
}

/** refresh 请求的并发去重 Promise（同一时刻只存在一个飞行中的 refresh）。 */
let refreshPromise: Promise<string> | null = null;

/**
 * 执行一次 token 刷新（带并发去重）。
 * 成功返回新的 accessToken；失败抛错并清空会话。
 */
async function refreshAccessToken(): Promise<string> {
	if (refreshPromise) return refreshPromise;

	refreshPromise = (async () => {
		const snapshot = authSnapshot;
		const refreshToken = snapshot?.refreshToken ?? null;

		if (!snapshot || !refreshToken) {
			snapshot?.clearSession();
			throw new ApiClientError(
				401,
				'NO_REFRESH_TOKEN',
				getErrorMessage('errors.api.sessionExpired', '会话已失效，请重新登录')
			);
		}

		const res = await fetch(`${ENV.apiBaseUrl}/auth/refresh`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ refreshToken })
		});

		if (!res.ok) {
			snapshot.clearSession();
			throw new ApiClientError(
				res.status,
				'REFRESH_FAILED',
				getErrorMessage('errors.api.loginExpired', '登录已过期，请重新登录')
			);
		}

		const body = (await res.json()) as {
			data?: { accessToken?: string; refreshToken?: string };
		};
		const newAccessToken = body.data?.accessToken;
		// 契约 v1.2：refreshToken 轮换后端会下发新 token，必须写回内存/持久化
		const newRefreshToken = body.data?.refreshToken ?? null;

		if (!newAccessToken) {
			snapshot.clearSession();
			throw new ApiClientError(
				401,
				'REFRESH_NO_TOKEN',
				getErrorMessage('errors.api.refreshFailed', '刷新失败，请重新登录')
			);
		}

		snapshot.setTokens({
			accessToken: newAccessToken,
			...(newRefreshToken ? { refreshToken: newRefreshToken } : {})
		});

		return newAccessToken;
	})();

	try {
		return await refreshPromise;
	} finally {
		// 无论成功失败都释放去重锁，让下一次请求可以重新尝试
		refreshPromise = null;
	}
}

export interface RequestOptions extends Omit<RequestInit, 'body'> {
	/** 请求体（对象会被 JSON 序列化；FormData 等原样透传） */
	body?: unknown;
	/** 是否需要鉴权（默认 true；登录/刷新等接口设 false 避免死循环） */
	auth?: boolean;
	/** 是否允许 401 自动刷新并重试（默认 true） */
	allowRetry?: boolean;
}

/** 发起一次 API 请求，返回信封内的 `data`。 */
export async function fetchApi<T>(path: string, options: RequestOptions = {}): Promise<T> {
	const envelope = await fetchApiRaw(path, options);

	return envelope.data as T;
}

/** 发起请求并返回完整信封 `{ data, pagination? }`。 */
export async function fetchApiRaw(
	path: string,
	options: RequestOptions = {}
): Promise<{ data: unknown; pagination?: unknown }> {
	const { body, auth = true, allowRetry = true, headers, signal, ...rest } = options;

	// 进度条：仅业务请求触发（auth: false 为登录/刷新等内部请求，跳过）。
	if (auth) progressStart();

	try {
		const requestHeaders: Record<string, string> = {
			...(headers as Record<string, string> | undefined)
		};

		if (body !== undefined && !(body instanceof FormData)) {
			requestHeaders['Content-Type'] = 'application/json';
		}

		if (auth) {
			const token = authSnapshot?.accessToken ?? null;

			if (token) requestHeaders['Authorization'] = `Bearer ${token}`;
		}

		const finalBody = body === undefined || body instanceof FormData ? body : JSON.stringify(body);

		const response = await fetch(`${ENV.apiBaseUrl}${path}`, {
			...rest,
			signal: createRequestSignal(signal),
			headers: requestHeaders,
			body: finalBody as BodyInit | undefined
		});

		// 401：尝试刷新 token 并重试一次（避免无限递归：重试请求 allowRetry=false）
		if (response.status === 401 && auth && allowRetry) {
			try {
				await refreshAccessToken();
			} catch {
				redirectToSignIn();
				throw new ApiClientError(
					401,
					'UNAUTHORIZED',
					getErrorMessage('errors.api.loginExpired', '登录已过期，请重新登录')
				);
			}

			return fetchApiRaw(path, { ...options, allowRetry: false });
		}

		if (response.status === 204) {
			return { data: null };
		}

		const json = await readJsonResponse(response);

		if (!response.ok) {
			const err = (json ?? {}) as ApiErrorBody;

			// 演示只读守卫（契约 v1.10.0）：DEMO_MODE 下所有非白名单写请求均返回此码，
			// 在拦截器层统一本地化 message，各页面既有错误 toast 原样呈现。
			const message =
				err.code === 'DEMO_READONLY'
					? getErrorMessage('errors.api.demoReadonly', '演示环境，禁止修改数据')
					: (err.message ??
						getErrorMessage('errors.api.requestFailed', '请求失败（{{status}}）', {
							status: response.status
						}));

			throw new ApiClientError(response.status, err.code, message);
		}

		// 信封约定：{ data } 或 { data, pagination }
		if (json && typeof json === 'object' && 'data' in json) {
			return json;
		}

		return { data: json };
	} finally {
		if (auth) progressStop();
	}
}

function serializeQueryValue(value: unknown): string {
	if (typeof value === 'string') return value;
	if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
		return value.toString();
	}

	return JSON.stringify(value) ?? '';
}

/** 将查询参数对象序列化为 query string（跳过 undefined / null / 空字符串）。 */
export function buildQueryString(params: ListQueryParams): string {
	const search = new URLSearchParams();

	for (const [key, value] of Object.entries(params)) {
		if (value === undefined || value === null || value === '') continue;
		search.set(key, serializeQueryValue(value));
	}

	const qs = search.toString();

	return qs ? `?${qs}` : '';
}

/** 列表请求封装：返回强类型的 `{ data, pagination }` 信封。 */
export async function fetchApiList<T>(
	path: string,
	params: ListQueryParams = {},
	options: RequestOptions = {}
): Promise<ApiListEnvelope<T>> {
	const envelope = await fetchApiRaw(`${path}${buildQueryString(params)}`, options);

	return envelope as ApiListEnvelope<T>;
}
