<script lang="ts">
	import type { Snippet } from 'svelte';
	import { afterNavigate, onNavigate } from '$app/navigation';
	import { page } from '$app/state';
	import { t } from '#lib/i18n/index.js';
	import { ENV } from '#lib/env.js';
	import { progressRouteBegin } from '#lib/progress.svelte.js';
	import { findRouteStaticMeta } from '#lib/route-meta.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';

	let { children }: { children?: Snippet } = $props();

	afterNavigate(() => {
		progressRouteBegin();
	});

	// 路由过渡动画基础（M0-3 #8 验证）：onNavigate 返回 Promise 时 SvelteKit 会等待其完成；
	// 配合 document.startViewTransition，让新页面 DOM 在过渡快照中完成提交。
	// 9 预设 / 3 档速度 / 方向反转在 M3 落到 ::view-transition-* CSS 上。
	onNavigate((navigation) => {
		if (typeof document.startViewTransition !== 'function') return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

		return new Promise<void>((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await navigation.complete;
			});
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
