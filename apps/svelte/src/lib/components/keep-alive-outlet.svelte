<script lang="ts">
	import type { Snippet } from 'svelte';
	import { tick, untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import type { MenuNode } from '#lib/api-types.js';
	import KeepAlivePane from '#lib/components/keep-alive-pane.svelte';
	import { hasKeepAliveRoute } from '#lib/keepalive-routes.js';
	import {
		commitNavigation,
		reconcileWithTabs,
		registerDisplayed,
		type PoolEntry
	} from '#lib/keepalive-pool.js';
	import { collectKeepAlivePaths } from '#lib/menu-utils.js';
	import { canRouteVt, resetMainScroll, startRouteVt } from '#lib/route-vt.js';
	import { designTheme } from '#lib/stores/design-theme-store.svelte.js';
	import { tabsStore } from '#lib/stores/tabs-store.svelte.js';
	import { cn } from '#lib/utils.js';

	/**
	 * 页面保活宿主（对齐 React KeepAliveOutlet）：
	 * - 池条目来自 keepalive-pool 纯函数（上限 10 / permanent 仅保留已打开标签）；
	 * - keepAlive 页面用 mount() 实例池渲染（隐藏仅切 class），其余路由照常渲染 children；
	 * - 标签刷新按 refreshSeq 重建实例，当前页且可 VT 时重播路由切换动画。
	 */
	let {
		pathname,
		menuTree,
		children
	}: {
		pathname: string;
		menuTree: MenuNode[];
		children?: Snippet;
	} = $props();

	const keepAlivePaths = $derived(collectKeepAlivePaths(menuTree));

	// 首帧同步登记当前路由，避免首次进入 keepAlive 页面先渲染 children 再卸载重挂载
	function initialPool(): PoolEntry[] {
		const opened = new SvelteSet(tabsStore.paths);
		let next = commitNavigation([], pathname, keepAlivePaths, opened);

		next = registerDisplayed(next, pathname, pathname, keepAlivePaths);
		next = reconcileWithTabs(next, opened, pathname, keepAlivePaths);

		return next;
	}

	let pool = $state<PoolEntry[]>(initialPool());
	let appliedSeq = $state<Record<string, number>>({ ...tabsStore.refreshSeq });

	$effect(() => {
		const path = pathname;
		const keep = keepAlivePaths;
		const opened = new SvelteSet(tabsStore.paths);
		const current = untrack(() => pool);
		let next = commitNavigation(current, path, keep, opened);

		next = registerDisplayed(next, path, path, keep);
		next = reconcileWithTabs(next, opened, path, keep);

		if (next !== current) pool = next;
	});

	$effect(() => {
		const seqMap = tabsStore.refreshSeq;
		const applied = untrack(() => appliedSeq);
		const pending = Object.keys(seqMap).filter(
			(path) => (seqMap[path] ?? 0) > (applied[path] ?? 0)
		);

		if (pending.length === 0) return;

		const path = untrack(() => pathname);
		const keep = untrack(() => keepAlivePaths);
		const commit = () => {
			appliedSeq = { ...seqMap };
			resetMainScroll();
		};

		if (
			designTheme.routeTransition !== 'none' &&
			canRouteVt() &&
			pending.includes(path) &&
			keep.has(path)
		) {
			document.documentElement.removeAttribute('data-rt-direction');
			const transition = startRouteVt(async () => {
				commit();
				await tick();
			});

			if (!transition) commit();
		} else {
			commit();
		}
	});

	const visibleEntries = $derived(
		pool.filter((entry) => entry.permanent && hasKeepAliveRoute(entry.path))
	);
	const activeKeepalive = $derived(
		keepAlivePaths.has(pathname) && visibleEntries.some((entry) => entry.path === pathname)
	);
</script>

{#each visibleEntries as entry (entry.path)}
	<div
		class={cn(entry.path === pathname ? 'block' : 'hidden')}
		data-keepalive-path={entry.path}
		aria-hidden={entry.path === pathname ? undefined : 'true'}
	>
		{#key `${entry.path}#${appliedSeq[entry.path] ?? 0}`}
			<KeepAlivePane path={entry.path} />
		{/key}
	</div>
{/each}

{#if !activeKeepalive}
	{#key appliedSeq[pathname] ?? 0}
		{@render children?.()}
	{/key}
{/if}
