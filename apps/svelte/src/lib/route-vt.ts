import type { MenuNode } from '#lib/api-types.js';
import { findActivePath } from '#lib/menu-utils.js';
import { MENUS_QUERY_KEY } from '#lib/menu-fetch.js';
import { queryClient } from '#lib/query-client.js';

/**
 * 路由过渡动画编排（对齐 React keep-alive-outlet 的 startRouteVt / Vue route-vt.ts）：
 * - 仅当浏览器支持 View Transitions 且未开启 reduced-motion 时启用；
 * - `html[data-route-vt]` 是 CSS 9 预设的播放门控，快速连续导航时用 seq 保证只清最新一次；
 * - 方向用菜单深度启发式：目标深度 < 来源深度则 `data-rt-direction="back"`。
 */
let routeVtSeq = 0;

export function canRouteVt(): boolean {
	if (typeof document === 'undefined') return false;
	if (typeof document.startViewTransition !== 'function') return false;

	return !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function startRouteVt(update: () => void | Promise<void>): ViewTransition | null {
	const root = document.documentElement;
	const seq = ++routeVtSeq;

	root.setAttribute('data-route-vt', '');

	try {
		const transition = document.startViewTransition(update);

		transition.ready.catch(() => {});
		transition.finished
			.finally(() => {
				if (seq === routeVtSeq) root.removeAttribute('data-route-vt');
			})
			.catch(() => {});

		return transition;
	} catch {
		root.removeAttribute('data-route-vt');
		return null;
	}
}

/** 按菜单深度设置 / 清除路由后退方向标记 */
export function applyRouteDirection(fromPath: string, toPath: string): void {
	const tree = queryClient.getQueryData<MenuNode[]>(MENUS_QUERY_KEY) ?? [];
	const depth = (path: string) => findActivePath(tree, path).length;
	const root = document.documentElement;

	if (depth(toPath) < depth(fromPath)) {
		root.setAttribute('data-rt-direction', 'back');
	} else {
		root.removeAttribute('data-rt-direction');
	}
}

/** 后台主体滚动容器回顶（SvelteKit 只恢复 window 滚动） */
export function resetMainScroll(): void {
	const container = document.querySelector<HTMLElement>('[data-vt-name="main-content"]');

	if (container) container.scrollTop = 0;
}
