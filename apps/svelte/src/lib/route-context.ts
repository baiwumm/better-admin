import { getContext } from 'svelte';

/** 保活实例的路由路径上下文：mount() 时注入，布局/守卫之外的池内页面读取自身 pathname。 */
export const ROUTE_PATH_CONTEXT_KEY = Symbol('better-admin-route-path');

/** 在组件初始化期调用：返回所属保活实例的 pathname；非保活渲染返回 null。 */
export function getInstancePathname(): string | null {
	return getContext<string | null | undefined>(ROUTE_PATH_CONTEXT_KEY) ?? null;
}

/** 构造 mount() 的 context 注入表（非响应式，仅在挂载时读取一次） */
export function createRouteContext(pathname: string): Map<symbol, string> {
	return new Map([[ROUTE_PATH_CONTEXT_KEY, pathname]]);
}
