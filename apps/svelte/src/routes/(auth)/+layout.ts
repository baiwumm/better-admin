import { redirect } from '@sveltejs/kit';

import { authStore } from '#lib/stores/auth-store.svelte.js';

/** 已登录用户访问任一认证页 → 直接回首页（与 React (auth)/route.tsx 一致） */
export function load() {
	if (authStore.isAuthenticated) {
		throw redirect(302, '/');
	}

	return {};
}
