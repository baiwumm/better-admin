<script lang="ts">
	import type { Snippet } from 'svelte';
	import { tick } from 'svelte';
	import { afterNavigate, onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { t } from '#lib/i18n/index.js';
	import { ENV } from '#lib/env.js';
	import { progressRouteBegin } from '#lib/progress.svelte.js';
	import { findRouteStaticMeta } from '#lib/route-meta.js';
	import { applyRouteDirection, canRouteVt, resetMainScroll, startRouteVt } from '#lib/route-vt.js';
	import { designTheme } from '#lib/stores/design-theme-store.svelte.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';

	let { children }: { children?: Snippet } = $props();

	afterNavigate((navigation) => {
		progressRouteBegin();

		// 无路由动画（偏好 none / reduced-motion / 浏览器不支持 VT）时 onNavigate 会提前返回，
		// 主体滚动容器需在此补回顶（SvelteKit 只管理 window 滚动）
		const fromPath = navigation.from?.url.pathname;
		const toPath = navigation.to?.url.pathname;

		if (
			fromPath &&
			toPath &&
			fromPath !== toPath &&
			(designTheme.routeTransition === 'none' || !canRouteVt())
		) {
			void tick().then(() => resetMainScroll());
		}
	});

	// 路由过渡动画（M3-5，对齐 React KeepAliveOutlet / Vue route-vt 编排）：
	// - 仅 admin 布局内、pathname 变化的客户端导航播放；偏好 routeTransition=none、
	//   浏览器不支持或 reduced-motion 时直接放行；
	// - onNavigate 返回 Promise：在 VT update 回调中先 resolve() 放行 SvelteKit 提交，
	//   再等 navigation.complete 与 tick() 让新页面 DOM 提交（新帧捕获）后回顶主体滚动。
	onNavigate((navigation) => {
		if (navigation.shallow || navigation.willUnload) return;

		const from = navigation.from;
		const to = navigation.to;

		if (!from || !to) return;
		if (from.url.pathname === to.url.pathname) return;

		const isAdminRoute = (id: string | null | undefined) => !!id && id.startsWith('/(app)');

		if (!isAdminRoute(from.route.id) || !isAdminRoute(to.route.id)) return;
		if (designTheme.routeTransition === 'none' || !canRouteVt()) return;

		applyRouteDirection(from.url.pathname, to.url.pathname);

		return new Promise<void>((resolve) => {
			const transition = startRouteVt(async () => {
				resolve();

				try {
					await navigation.complete;
				} catch {
					// 导航被中断 / 重定向：吞掉，保证 VT 回调结束
				}

				await tick();
				resetMainScroll();
			});

			if (!transition) resolve();
		});
	});

	// 全局同步浏览器标签页标题：`${页面标题} - ${品牌名}`
	$effect(() => {
		const pathname = page.url.pathname;
		void languageStore.language;
		const meta = findRouteStaticMeta(pathname);

		document.title = meta ? `${t(meta.titleKey)} - ${ENV.appName}` : ENV.appName;
	});
</script>

{@render children?.()}
