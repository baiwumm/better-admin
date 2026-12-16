import { getContext } from 'svelte';
import type { QueryClient } from '@tanstack/svelte-query';

/** 保活实例的路由路径上下文：mount() 时注入，布局/守卫之外的池内页面读取自身 pathname。 */
export const ROUTE_PATH_CONTEXT_KEY = Symbol('better-admin-route-path');

/** 在组件初始化期调用：返回所属保活实例的 pathname；非保活渲染返回 null。 */
export function getInstancePathname(): string | null {
	try {
		return getContext<string | null | undefined>(ROUTE_PATH_CONTEXT_KEY) ?? null;
	} catch {
		return null;
	}
}

/**
 * 构造 mount() 的 context 注入表（非响应式，仅在挂载时读取一次）：
 * - 路由 pathname；
 * - QueryClient（保持与 @tanstack/svelte-query 的 context key 一致，mount() 不会继承外层组件上下文）。
 */
export function createRouteContext(
	pathname: string,
	queryClient?: QueryClient
): Map<string | symbol, unknown> {
	const context = new Map<string | symbol, unknown>([[ROUTE_PATH_CONTEXT_KEY, pathname]]);

	if (queryClient) context.set('$$_queryClient', queryClient);

	return context;
}
