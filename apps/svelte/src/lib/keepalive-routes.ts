import type { Component } from 'svelte';

const pageModules = import.meta.glob<{ default: Component<Record<string, never>> }>(
	'/src/routes/(app)/**/+page.svelte'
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
