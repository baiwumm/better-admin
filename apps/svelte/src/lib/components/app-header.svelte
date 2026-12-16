<script lang="ts">
	import Maximize from '@lucide/svelte/icons/maximize';
	import Minimize from '@lucide/svelte/icons/minimize';
	import Search from '@lucide/svelte/icons/search';
	import { page } from '$app/state';
	import * as Breadcrumb from '#lib/components/ui/breadcrumb/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Separator } from '#lib/components/ui/separator/index.js';
	import * as Sidebar from '#lib/components/ui/sidebar/index.js';
	import CommandPalette from '#lib/components/command-palette.svelte';
	import LanguageSwitcher from '#lib/components/language-switcher.svelte';
	import NoticeBell from '#lib/components/notice-bell.svelte';
	import ThemeModeSwitcher from '#lib/components/theme-mode-switcher.svelte';
	import ThemeSettingsDrawer from '#lib/components/theme-settings-drawer.svelte';
	import { useMenus } from '#lib/hooks/use-menus.js';
	import { t } from '#lib/i18n/index.js';
	import { getMenuLabel } from '#lib/menu-i18n.js';
	import { findActivePath, getBreadcrumbNodes } from '#lib/menu-utils.js';
	import { filterHiddenMenus } from '#lib/permission.js';
	import { findRouteStaticMeta } from '#lib/route-meta.js';
	import { tabsStore } from '#lib/stores/tabs-store.svelte.js';

	const menusQuery = useMenus();
	const menuTree = $derived($menusQuery.data ?? []);
	const pathname = $derived(page.url.pathname);
	let commandOpen = $state(false);

	const sidebar = Sidebar.useSidebar();
	const triggerLabel = $derived(
		sidebar.isMobile
			? t('layout.header.openSidebar')
			: sidebar.state === 'collapsed'
				? t('layout.header.expandSidebar')
				: t('layout.header.collapseSidebar')
	);

	// 全屏切换（对齐 React FullscreenButton：以 document.fullscreenElement 为准，
	// 监听 fullscreenchange 让 F11 / Esc 等外部途径也能同步图标与可访问名称）
	let isFullscreen = $state(false);

	$effect(() => {
		const sync = () => {
			isFullscreen = document.fullscreenElement != null;
		};

		sync();
		document.addEventListener('fullscreenchange', sync);

		return () => document.removeEventListener('fullscreenchange', sync);
	});

	function toggleFullscreen() {
		if (document.fullscreenElement) {
			void document.exitFullscreen();
		} else {
			void document.documentElement.requestFullscreen();
		}
	}

	const crumbs = $derived.by(() => {
		const tree = filterHiddenMenus(menuTree);
		const activePath = findActivePath(tree, pathname);

		if (activePath.length > 0) {
			return getBreadcrumbNodes(tree, activePath).map((node) => ({
				id: node.id,
				label: getMenuLabel(node, t)
			}));
		}

		// 非菜单路由（公告详情等）：优先 tabs meta（动态标题 + parentTitle 两级面包屑），再静态兜底
		const snapshot = tabsStore.meta[pathname];

		if (snapshot?.title) {
			return snapshot.parentTitle
				? [
						{ id: `${pathname}#parent`, label: snapshot.parentTitle },
						{ id: pathname, label: snapshot.title }
					]
				: [{ id: pathname, label: snapshot.title }];
		}

		const meta = findRouteStaticMeta(pathname);

		return meta ? [{ id: pathname, label: t(meta.titleKey) }] : [];
	});
</script>

<header
	class="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background px-3 md:px-4"
>
	<Sidebar.Trigger aria-label={triggerLabel} />
	<Separator orientation="vertical" class="hidden h-5 md:block" />

	{#if crumbs.length > 0}
		<Breadcrumb.Root class="hidden min-w-0 md:block">
			<Breadcrumb.List>
				{#each crumbs as item, index (item.id)}
					<Breadcrumb.Item class="max-w-60 min-w-0">
						{#if index === crumbs.length - 1}
							<Breadcrumb.Page class="truncate">{item.label}</Breadcrumb.Page>
						{:else}
							<Breadcrumb.Page class="truncate text-muted-foreground">
								{item.label}
							</Breadcrumb.Page>
						{/if}
					</Breadcrumb.Item>
					{#if index < crumbs.length - 1}
						<Breadcrumb.Separator />
					{/if}
				{/each}
			</Breadcrumb.List>
		</Breadcrumb.Root>
	{/if}

	<div class="flex flex-1 items-center justify-end gap-1.5">
		<Button
			variant="ghost"
			size="icon-sm"
			class="sm:hidden"
			aria-label={t('layout.search.label')}
			aria-keyshortcuts="Meta+K Control+K"
			onclick={() => (commandOpen = true)}
		>
			<Search class="size-4" />
		</Button>
		<Button
			variant="outline"
			size="sm"
			class="hidden w-44 justify-start gap-2 text-muted-foreground sm:inline-flex"
			aria-label={t('layout.search.label')}
			aria-keyshortcuts="Meta+K Control+K"
			onclick={() => (commandOpen = true)}
		>
			<Search class="size-4" />
			<span class="truncate">{t('layout.search.placeholder')}</span>
			<kbd class="ms-auto rounded border border-border px-1.5 py-0.5 text-[10px] font-medium">
				Ctrl K
			</kbd>
		</Button>
		<NoticeBell />
		<Button
			variant="ghost"
			size="icon-sm"
			aria-label={isFullscreen ? t('layout.fullscreen.exit') : t('layout.fullscreen.enter')}
			onclick={toggleFullscreen}
		>
			{#if isFullscreen}
				<Minimize class="size-4" />
			{:else}
				<Maximize class="size-4" />
			{/if}
		</Button>
		<LanguageSwitcher />
		<ThemeModeSwitcher />
		<ThemeSettingsDrawer />
	</div>
</header>

<CommandPalette bind:open={commandOpen} />
