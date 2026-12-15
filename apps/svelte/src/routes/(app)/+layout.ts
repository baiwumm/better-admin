import { redirect } from '@sveltejs/kit';

import { authStore } from '#lib/stores/auth-store.svelte.js';

/**
 * 受保护路由守卫：未登录跳登录页（带 redirect 回跳参数）。
 * 根路径不带 redirect（首页本就是登录后的默认落点）；其余路径保留 redirect。
 */
export function load({ url }: { url: URL }) {
	if (!authStore.accessToken) {
		const target =
			url.pathname === '/'
				? '/sign-in'
				: `/sign-in?redirect=${encodeURIComponent(url.pathname + url.search)}`;

		throw redirect(302, target);
	}

	return {};
}
