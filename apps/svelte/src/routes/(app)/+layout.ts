import { requireAuth } from '#lib/route-guard.js';

/** 受保护路由守卫：未登录跳登录页（带 redirect 回跳参数）。 */
export function load({ url }: { url: URL }) {
	requireAuth(url);

	return {};
}
