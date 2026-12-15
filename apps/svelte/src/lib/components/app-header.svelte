<script lang="ts">
	import Search from '@lucide/svelte/icons/search';
	import { page } from '$app/state';
	import * as Breadcrumb from '#lib/components/ui/breadcrumb/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Separator } from '#lib/components/ui/separator/index.js';
	import * as Sidebar from '#lib/components/ui/sidebar/index.js';
	import LanguageSwitcher from '#lib/components/language-switcher.svelte';
	import ThemeModeSwitcher from '#lib/components/theme-mode-switcher.svelte';
	import { useMenus } from '#lib/hooks/use-menus.js';
	import { t } from '#lib/i18n/index.js';
	import { getMenuLabel } from '#lib/menu-i18n.js';
	import { findActivePath, getBreadcrumbNodes } from '#lib/menu-utils.js';
	import { filterHiddenMenus } from '#lib/permission.js';
	import { findRouteStaticMeta } from '#lib/route-meta.js';
	
	const menusQuery = useMenus();
	const menuTree = $derived($menusQuery.data ?? []);
	const pathname = $derived(page.url.pathname);

	const crumbs = $derived.by(() => {
		const tree = filterHiddenMenus(menuTree);
		const activePath = findActivePath(tree, pathname);

		if (activePath.length > 0) {
			return getBreadcrumbNodes(tree, activePath).map((node) => ({
				id: node.id,
				label: getMenuLabel(node, t)
			}));
		}

		const meta = findRouteStaticMeta(pathname);

		return meta ? [{ id: pathname, label: t(meta.titleKey) }] : [];
	});
</script>

<header class="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-background px-3 md:px-4">
	<Sidebar.Trigger aria-label={t('layout.header.collapseSidebar')} />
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
			variant="outline"
			size="sm"
			class="hidden w-44 justify-start gap-2 text-muted-foreground sm:inline-flex"
			aria-label={t('layout.search.label')}
			disabled
		>
			<Search class="size-4" />
			<span class="truncate">{t('layout.search.placeholder')}</span>
		</Button>
		<LanguageSwitcher />
		<ThemeModeSwitcher />
	</div>
</header>
