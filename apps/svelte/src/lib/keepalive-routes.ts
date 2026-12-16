import type { Component } from 'svelte';

// 注意：glob 模式不能包含 `(app)` 路由组（会被 Vite 当作扩展语法而匹配 0 个文件），
// 改为匹配全部 +page.svelte 后再按路由组过滤
const pageModules = import.meta.glob<{ default: Component<Record<string, never>> }>(
	'/src/routes/**/+page.svelte'
);

interface RouteEntry {
	path: string;
	loader: () => Promise<{ default: Component<Record<string, never>> }>;
}

/** 把文件路径转成路由 path（route group 去掉；动态段不参与精确保活路由） */
function toRoutePath(file: string): string | null {
	if (file.includes('[')) return null;

	const withoutPrefix = file.replace('/src/routes', '').replace('/+page.svelte', '');
	const segments = withoutPrefix
		.split('/')
		.filter((segment) => segment && !segment.startsWith('('));

	return '/' + segments.join('/');
}

const routeEntries: RouteEntry[] = [];

for (const [file, loader] of Object.entries(pageModules)) {
	// 仅 admin 布局内页面参与 KeepAlive（登录页/错误页等不在池中）
	if (!file.includes('/(app)/')) continue;

	const routePath = toRoutePath(file);

	if (routePath !== null) routeEntries.push({ path: routePath, loader });
}

export function hasKeepAliveRoute(path: string): boolean {
	return routeEntries.some((entry) => entry.path === path);
}

export function findRouteLoader(
	path: string
): (() => Promise<{ default: Component<Record<string, never>> }>) | null {
	return routeEntries.find((entry) => entry.path === path)?.loader ?? null;
}
