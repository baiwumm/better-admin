import { requireAuth } from '#lib/route-guard.js';

/** 未登录访问错误页一律先过登录（携带回跳地址），错误页不匿名可见（对齐 React 基准）。 */
export function load({ url }: { url: URL }) {
	requireAuth(url);

	return {};
}
