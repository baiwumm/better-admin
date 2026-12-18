import { createQuery } from '@tanstack/svelte-query';

import { fetchMenus, MENUS_QUERY_KEY } from '#lib/menu-fetch.js';

/** 菜单查询选项（auth-store 预取与组件查询共用）。 */
export function menusQueryOptions() {
	return {
		queryKey: MENUS_QUERY_KEY,
		queryFn: fetchMenus,
		staleTime: 60_000
	} as const;
}

/**
 * 获取「当前用户可见」的菜单树（权限过滤后，供侧边栏与菜单路由守卫使用）。
 */
export function useMenus() {
	return createQuery(menusQueryOptions());
}
