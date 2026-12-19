import { describe, expect, it } from 'vitest';
import { findRouteStaticMeta, matchRoutePattern, ROUTE_STATIC_META } from '../route-meta.js';

/** 与 React 端 staticData / 后端菜单 i18nKey 同源的 10 条 Playground 路由。 */
const PLAYGROUND_ROUTES: Record<string, string> = {
	'/playground/code-block': 'menu.playground.codeBlock',
	'/playground/count-to/number-flow': 'menu.playground.numberFlow',
	'/playground/count-to/animated-counter': 'menu.playground.animatedCounter',
	'/playground/ai-kit/fluid-orb': 'menu.playground.fluidOrb',
	'/playground/ai-kit/grid-reveal': 'menu.playground.gridReveal',
	'/playground/ai-kit/matrix-orb': 'menu.playground.matrixOrb',
	'/playground/github-activity': 'menu.playground.githubActivity',
	'/playground/theme-switch-animation': 'menu.playground.themeSwitchAnimation',
	'/playground/loaders': 'menu.playground.loaders',
	'/playground/okr-tree': 'menu.playground.okrTree'
};

describe('Playground 路由标题兜底', () => {
	for (const [path, titleKey] of Object.entries(PLAYGROUND_ROUTES)) {
		it(`${path} 命中 ${titleKey}`, () => {
			expect(findRouteStaticMeta(path)).toEqual(expect.objectContaining({ titleKey }));

			const meta = ROUTE_STATIC_META.get(path);

			expect(meta?.titleKey).toBe(titleKey);
			expect(meta?.icon).toBeTruthy();
		});
	}

	it('10 条路由全部为精确注册', () => {
		expect(Object.keys(PLAYGROUND_ROUTES)).toHaveLength(10);

		for (const path of Object.keys(PLAYGROUND_ROUTES)) {
			expect(ROUTE_STATIC_META.has(path)).toBe(true);
		}
	});

	it('未知路由仍返回 undefined（app-root 回退应用名）', () => {
		expect(findRouteStaticMeta('/playground/not-exists')).toBeUndefined();
	});
});

describe('matchRoutePattern', () => {
	it('动态段匹配任意非空段', () => {
		expect(matchRoutePattern('/org/notices/$noticeId', '/org/notices/n-1')).toBe(true);
		expect(matchRoutePattern('/org/notices/$noticeId', '/org/notices')).toBe(false);
	});

	it('静态段精确匹配', () => {
		expect(matchRoutePattern('/settings/users', '/settings/roles')).toBe(false);
	});
});
