<script lang="ts">
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { createQuery } from '@tanstack/svelte-query';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Sidebar from '#lib/components/ui/sidebar/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import AppHeader from '#lib/components/app-header.svelte';
	import AppSidebar from '#lib/components/app-sidebar.svelte';
	import { useMenus } from '#lib/hooks/use-menus.js';
	import { MENUS_QUERY_KEY } from '#lib/menu-fetch.js';
	import { queryClient } from '#lib/query-client.js';
	import { t } from '#lib/i18n/index.js';
	import { collectMenuPaths } from '#lib/menu-utils.js';
	import { isLoginRequiredPath } from '#lib/route-access.js';
	import { fetchApi } from '#lib/api-client.js';
	import { AUTH_ME_QUERY_KEY, authStore } from '#lib/stores/auth-store.svelte.js';
	import type { AuthUser } from '#lib/api-types.js';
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

	let syncedUserId = '';
	$effect(() => {
		const data = $meQuery.data;

		if (data && syncedUserId !== data.id) {
			syncedUserId = data.id;
			authStore.setUser(data);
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
			void goto('/403', { replaceState: true });
		}
	});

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
		<main
			class="min-h-0 flex-1 overflow-y-auto {isFullWidthPage ? '' : 'p-4 md:p-6'}"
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
							onclick={() => void queryClient.refetchQueries({ queryKey: MENUS_QUERY_KEY, exact: true })}
						>
							{t('common.retry')}
						</Button>
					</div>
				{:else}
					<div class="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-muted-foreground">
						<Spinner class="size-6" />
						<p class="text-sm">{t('layout.overlay.verifyingPermission')}</p>
					</div>
				{/if}
			{:else}
				{@render children()}
			{/if}
		</main>
	</Sidebar.Inset>
</Sidebar.Provider>
