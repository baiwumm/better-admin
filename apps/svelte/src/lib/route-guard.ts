import { redirect } from '@sveltejs/kit';

import { authStore } from '#lib/stores/auth-store.svelte.js';

/**
 * 受保护路由守卫（路由 load 共用）：未登录跳登录页并携带站内回跳地址。
 * 根路径不带 redirect（首页本就是登录后的默认落点）；其余路径保留完整查询串。
 */
export function requireAuth(url: URL): void {
	if (authStore.accessToken) return;

	throw redirect(
		302,
		url.pathname === '/'
			? '/sign-in'
			: `/sign-in?redirect=${encodeURIComponent(url.pathname + url.search)}`
	);
}
