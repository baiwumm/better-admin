/**
 * 路由标题 / 图标兜底映射：为「不在菜单树中的路由」（登录白名单页、
 * 通知详情等动态路由、错误页）以及菜单页提供标题 i18n key 与图标兜底来源，
 * 与 React 端 route-title.ts 的 staticData 兜底同源（同一套 i18n key）。
 */

export type RouteStaticMeta = {
	titleKey: string;
	icon?: string;
};

/** 路由模板（动态段以 $xxx 表示）→ 兜底元数据 */
export const ROUTE_STATIC_META: ReadonlyMap<string, RouteStaticMeta> = new Map([
	['/sign-in', { titleKey: 'auth.signIn.title' }],
	['/', { titleKey: 'menu.pageTitle.console', icon: 'layout-dashboard' }],
	['/account', { titleKey: 'menu.pageTitle.account', icon: 'id-card' }],
	['/my-notices', { titleKey: 'menu.pageTitle.myNotices', icon: 'bell-ring' }],
	['/settings/users', { titleKey: 'menu.pageTitle.users', icon: 'users' }],
	['/settings/roles', { titleKey: 'menu.pageTitle.roles', icon: 'shield' }],
	['/settings/permissions', { titleKey: 'menu.pageTitle.permissions', icon: 'key-round' }],
	['/settings/menus', { titleKey: 'menu.pageTitle.menus', icon: 'menu' }],
	['/settings/dicts', { titleKey: 'menu.pageTitle.dicts', icon: 'book-text' }],
	['/settings/logs', { titleKey: 'menu.pageTitle.logs', icon: 'scroll-text' }],
	['/org/depts', { titleKey: 'menu.pageTitle.depts', icon: 'network' }],
	['/org/posts', { titleKey: 'menu.pageTitle.posts', icon: 'briefcase' }],
	['/org/directory', { titleKey: 'menu.pageTitle.directory', icon: 'book-user' }],
	['/org/notices', { titleKey: 'menu.pageTitle.notices', icon: 'megaphone' }],
	['/org/notices/$noticeId', { titleKey: 'menu.pageTitle.notices', icon: 'megaphone' }],
	['/org/chart', { titleKey: 'menu.pageTitle.chart', icon: 'git-fork' }],
	// Playground 10 路由：与 React staticData 的 titleKey / 菜单 icon 同源
	['/playground/code-block', { titleKey: 'menu.playground.codeBlock', icon: 'square-code' }],
	[
		'/playground/count-to/number-flow',
		{ titleKey: 'menu.playground.numberFlow', icon: 'arrow-up-1-0' }
	],
	[
		'/playground/count-to/animated-counter',
		{ titleKey: 'menu.playground.animatedCounter', icon: 'tally-5' }
	],
	['/playground/ai-kit/fluid-orb', { titleKey: 'menu.playground.fluidOrb', icon: 'orbit' }],
	['/playground/ai-kit/grid-reveal', { titleKey: 'menu.playground.gridReveal', icon: 'grid-2x2' }],
	['/playground/ai-kit/matrix-orb', { titleKey: 'menu.playground.matrixOrb', icon: 'atom' }],
	[
		'/playground/github-activity',
		{ titleKey: 'menu.playground.githubActivity', icon: 'calendar-days' }
	],
	[
		'/playground/theme-switch-animation',
		{ titleKey: 'menu.playground.themeSwitchAnimation', icon: 'sun-moon' }
	],
	['/playground/loaders', { titleKey: 'menu.playground.loaders', icon: 'loader-circle' }],
	['/playground/okr-tree', { titleKey: 'menu.playground.okrTree', icon: 'workflow' }],
	['/exception/403', { titleKey: 'menu.exception.403' }],
	['/exception/404', { titleKey: 'menu.exception.404' }],
	['/exception/500', { titleKey: 'menu.exception.500' }],
	['/403', { titleKey: 'errors.forbidden.title' }],
	['/404', { titleKey: 'errors.notFound.title' }],
	['/500', { titleKey: 'errors.serverError.title' }]
]);

/** 路由模板段级匹配：$xxx 动态段通配任意非空段，其余段精确相等。 */
export function matchRoutePattern(pattern: string, pathname: string): boolean {
	const patternSegments = pattern.split('/');
	const pathSegments = pathname.split('/');

	if (patternSegments.length !== pathSegments.length) return false;

	return patternSegments.every(
		(segment, index) => segment.startsWith('$') || segment === pathSegments[index]
	);
}

/** 查询路径的兜底元数据：精确命中，未命中按动态段模板匹配。 */
export function findRouteStaticMeta(pathname: string): RouteStaticMeta | undefined {
	const exact = ROUTE_STATIC_META.get(pathname);

	if (exact !== undefined) return exact;

	for (const [pattern, meta] of ROUTE_STATIC_META) {
		if (matchRoutePattern(pattern, pathname)) return meta;
	}

	return undefined;
}
