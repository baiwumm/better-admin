<script lang="ts">
	import { untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { createQuery } from '@tanstack/svelte-query';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Sidebar from '#lib/components/ui/sidebar/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import AppHeader from '#lib/components/app-header.svelte';
	import AppSidebar from '#lib/components/app-sidebar.svelte';
	import KeepAliveOutlet from '#lib/components/keep-alive-outlet.svelte';
	import TagsBar from '#lib/components/tags-bar.svelte';
	import { useMenus } from '#lib/hooks/use-menus.js';
	import { MENUS_QUERY_KEY } from '#lib/menu-fetch.js';
	import { queryClient } from '#lib/query-client.js';
	import { t } from '#lib/i18n/index.js';
	import { collectMenuPaths, flattenLeafMenus } from '#lib/menu-utils.js';
	import { getMenuLabel } from '#lib/menu-i18n.js';
	import {
		LOGIN_REQUIRED_PATHS,
		LOGIN_REQUIRED_PREFIXES,
		isLoginRequiredPath
	} from '#lib/route-access.js';
	import { fetchApi } from '#lib/api-client.js';
	import { AUTH_ME_QUERY_KEY, authStore } from '#lib/stores/auth-store.svelte.js';
	import { designTheme } from '#lib/stores/design-theme-store.svelte.js';
	import { tabsStore } from '#lib/stores/tabs-store.svelte.js';
	import { cn } from '#lib/utils.js';
	import type { AuthUser, MenuNode } from '#lib/api-types.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	let sidebarOpen = $state(true);

	const menusQuery = useMenus();
	const menuTree = $derived($menusQuery.data);
	const isLoading = $derived($menusQuery.isPending);
	const isError = $derived($menusQuery.isError);

	const pathname = $derived(page.url.pathname);

	// 当前用户快照同步（/auth/me）：管理员修改角色授权后「刷新页面生效」
	const meQuery = createQuery({
		queryKey: AUTH_ME_QUERY_KEY,
		queryFn: () => fetchApi<AuthUser>('/auth/me'),
		enabled: authStore.isAuthenticated,
		staleTime: 30_000,
		retry: false
	});

	$effect(() => {
		const data = $meQuery.data;

		// 每次 /auth/me 返回新快照（含管理员调整后的权限位）都写回 store，
		// 对齐 React 端 useAuthSync 的每次 data 变更覆盖语义（不只按用户 id 变化）；
		// untrack 避免 effect 追踪 setUser 内部读写的 authStore 状态而循环触发自身
		if (data) {
			untrack(() => authStore.setUser(data));
		}
	});

	const allowedPaths = $derived(menuTree ? collectMenuPaths(menuTree) : new Set<string>());
	const isWhitelisted = $derived(isLoginRequiredPath(pathname));

	const isAllowedByParentPath = $derived.by(() => {
		if (allowedPaths.has(pathname)) return true;

		const segments = pathname.split('/').filter(Boolean);

		for (let i = segments.length - 1; i > 0; i--) {
			const parentPath = '/' + segments.slice(0, i).join('/');

			if (allowedPaths.has(parentPath)) return true;
		}

		return false;
	});

	const forbidden = $derived(
		authStore.isAuthenticated &&
			!isLoading &&
			!isError &&
			menuTree !== undefined &&
			!isWhitelisted &&
			!isAllowedByParentPath
	);

	$effect(() => {
		if (forbidden) {
			// 标签登记子效果可能已记录当前无权路径，先撤销再替换跳转 403
			tabsStore.closePath(pathname, pathname);
			void goto('/403', { replace: true });
		}
	});

	// 路由进入即登记到多标签页（pathname 为键；固定控制台由 store 保证存在）。
	// untrack：store 内部会读写 tabsStore 状态，不能让它成为本 effect 的依赖（否则自触发循环）
	$effect(() => {
		const path = pathname;

		untrack(() => tabsStore.openPath(path, path));
	});

	// 菜单就绪后按权限清理失效标签，并把全部菜单叶子标题快照写入 tabs meta
	const liveMetaEntries = $derived.by(() => {
		const tree: MenuNode[] = menuTree ?? [];
		const entries: Record<string, { title: string; icon: string }> = {};

		for (const node of flattenLeafMenus(tree)) {
			if (!node.to) continue;
			entries[node.to] = { title: getMenuLabel(node, t), icon: node.icon };
		}

		return entries;
	});

	$effect(() => {
		const tree = menuTree;

		if (!tree) return;

		const entries = liveMetaEntries;

		// untrack：pruneTabs / syncMeta 会读写 tabsStore.paths / meta，避免 effect 追踪
		// 自身写入的 store 状态导致 effect_update_depth_exceeded 无限循环
		untrack(() => {
			tabsStore.pruneTabs(
				new SvelteSet([...collectMenuPaths(tree), ...LOGIN_REQUIRED_PATHS]),
				LOGIN_REQUIRED_PREFIXES
			);
			tabsStore.syncMeta(entries);
		});
	});

	const showTabs = $derived(designTheme.showTabs);

	const FULL_WIDTH_ROUTES = [
		'/org/chart',
		'/my-notices',
		'/exception/403',
		'/exception/404',
		'/exception/500'
	];

	const isFullWidthPage = $derived(FULL_WIDTH_ROUTES.includes(pathname));
	const showOverlay = $derived(
		isLoading || (menuTree === undefined && !isError) || forbidden || isError
	);
</script>

<Sidebar.Provider bind:open={sidebarOpen} class="h-dvh overflow-hidden">
	<AppSidebar />
	<Sidebar.Inset class="min-h-0 overflow-hidden">
		<AppHeader />
		{#if showTabs}
			<TagsBar menuTree={menuTree ?? []} {pathname} />
		{/if}
		<div
			class={cn('route-vt-main min-h-0 flex-1 overflow-y-auto', !isFullWidthPage && 'p-4 md:p-6')}
			data-vt-name="main-content"
		>
			{#if showOverlay}
				{#if isError}
					<div
						class="flex min-h-[50vh] flex-col items-center justify-center gap-2 rounded-xl border border-border bg-card p-8 text-center"
					>
						<p class="font-medium">{t('layout.overlay.permissionCheckFailed')}</p>
						<p class="max-w-sm text-sm text-muted-foreground">
							{t('layout.overlay.permissionCheckFailedDesc')}
						</p>
						<Button
							variant="outline"
							size="sm"
							class="mt-2"
							onclick={() =>
								void queryClient.refetchQueries({ queryKey: MENUS_QUERY_KEY, exact: true })}
						>
							{t('common.retry')}
						</Button>
					</div>
				{:else}
					<div
						class="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-muted-foreground"
					>
						<Spinner class="size-6" />
						<p class="text-sm">{t('layout.overlay.verifyingPermission')}</p>
					</div>
				{/if}
			{:else}
				<KeepAliveOutlet {pathname} menuTree={menuTree ?? []}>
					{@render children()}
				</KeepAliveOutlet>
			{/if}
		</div>
	</Sidebar.Inset>
</Sidebar.Provider>
