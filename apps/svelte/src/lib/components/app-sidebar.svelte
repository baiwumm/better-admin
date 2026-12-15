<script lang="ts">
	import { mode } from 'mode-watcher';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import House from '@lucide/svelte/icons/house';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import * as Sidebar from '#lib/components/ui/sidebar/index.js';
	import SidebarUser from '#lib/components/sidebar-user.svelte';
	import { useMenus } from '#lib/hooks/use-menus.js';
	import { t } from '#lib/i18n/index.js';
	import { getMenuIcon } from '#lib/icon-map.js';
	import { CONSOLE_MENU_NODE } from '#lib/menu-fetch.js';
	import { getMenuLabel } from '#lib/menu-i18n.js';
	import { findActivePath } from '#lib/menu-utils.js';
	import { filterHiddenMenus } from '#lib/permission.js';
	import { ENV } from '#lib/env.js';
	import type { MenuNode } from '#lib/api-types.js';

	const menusQuery = useMenus();
	const menuTree = $derived($menusQuery.data);
	const isError = $derived($menusQuery.isError);
	const isLoading = $derived($menusQuery.isPending);

	const items = $derived(
		filterHiddenMenus(isError ? [CONSOLE_MENU_NODE] : (menuTree ?? []))
	);

	const sidebar = Sidebar.useSidebar();
	const collapsed = $derived(sidebar.state === 'collapsed');

	const pathname = $derived(page.url.pathname);
	const activePath = $derived(findActivePath(items, pathname));
	const expanded = $state<Record<string, boolean>>({});

	// 当前激活路径上的祖先分组自动展开
	$effect(() => {
		for (const id of activePath) {
			expanded[id] = true;
		}
	});

	function hasVisibleChildren(node: MenuNode): boolean {
		return Boolean(node.children?.length);
	}

	function toggleGroup(id: string) {
		expanded[id] = !expanded[id];
	}

	function navigateTo(to: string) {
		void goto(to);
		if (sidebar.isMobile) sidebar.setOpenMobile(false);
	}

	/** 折叠态：只显示叶子菜单（分组下子项平铺），每个项都有 tooltip */
	const flatLeaves = $derived.by(() => {
		const leaves: MenuNode[] = [];
		const walk = (nodes: MenuNode[]) => {
			for (const node of nodes) {
				if (node.children?.length) walk(node.children);
				else if (node.to) leaves.push(node);
			}
		};
		walk(items);
		return leaves;
	});

	const SIDEBAR_LINKS = [
		{ labelKey: 'layout.sidebar.docs', href: ENV.docsUrl, icon: BookOpen },
		{ labelKey: 'layout.sidebar.blog', href: ENV.blogUrl, icon: House }
	] as const;
</script>

<Sidebar.Root collapsible="icon" class="h-dvh">
	<Sidebar.Header class="border-b border-sidebar-border">
		<a
			href="/"
			class="flex items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-sidebar-accent group-data-[collapsible=icon]:justify-center"
			onclick={(e) => {
				e.preventDefault();
				navigateTo('/');
			}}
		>
			<img
				alt="Logo"
				class="size-8 shrink-0 rounded-lg"
				src={mode.current === 'dark' ? '/logo-dark.svg' : '/logo.svg'}
			/>
			<span class="truncate text-base font-bold group-data-[collapsible=icon]:hidden">
				{ENV.appName}
			</span>
		</a>
	</Sidebar.Header>

	<Sidebar.Content class="overflow-x-hidden">
		<Sidebar.Group>
			<Sidebar.GroupContent>
				<Sidebar.Menu>
					{#if isLoading}
						{#each [...Array(6).keys()] as i (i)}
							<Sidebar.MenuItem>
								<Sidebar.MenuSkeleton showIcon />
							</Sidebar.MenuItem>
						{/each}
					{:else if collapsed}
						{#each flatLeaves as node (node.id)}
							{@const Icon = getMenuIcon(node.icon)}
							<Sidebar.MenuItem>
								<Sidebar.MenuButton
									isActive={node.to === pathname}
									tooltipContent={getMenuLabel(node, t)}
									onclick={() => node.to && navigateTo(node.to)}
								>
									<Icon />
									<span>{getMenuLabel(node, t)}</span>
								</Sidebar.MenuButton>
							</Sidebar.MenuItem>
						{/each}
					{:else}
						{#each items as node (node.id)}
							{@const Icon = getMenuIcon(node.icon)}
							{#if hasVisibleChildren(node)}
								<Sidebar.MenuItem>
									<Sidebar.MenuButton
										isActive={activePath.includes(node.id)}
										aria-expanded={Boolean(expanded[node.id])}
										onclick={() => toggleGroup(node.id)}
									>
										<Icon />
										<span>{getMenuLabel(node, t)}</span>
										<span class="ml-auto text-xs text-muted-foreground">
											{expanded[node.id] ? '−' : '+'}
										</span>
									</Sidebar.MenuButton>
									{#if expanded[node.id]}
										<Sidebar.MenuSub class="ml-4 border-l border-sidebar-border pl-2">
											{#each filterHiddenMenus(node.children ?? []) as child (child.id)}
												{@const ChildIcon = getMenuIcon(child.icon)}
												<Sidebar.MenuSubItem>
													<Sidebar.MenuSubButton
														isActive={child.to === pathname}
														onclick={() => child.to && navigateTo(child.to)}
													>
														<ChildIcon />
														<span>{getMenuLabel(child, t)}</span>
													</Sidebar.MenuSubButton>
												</Sidebar.MenuSubItem>
											{/each}
										</Sidebar.MenuSub>
									{/if}
								</Sidebar.MenuItem>
							{:else if node.to}
								<Sidebar.MenuItem>
									<Sidebar.MenuButton
										isActive={node.to === pathname}
										tooltipContent={getMenuLabel(node, t)}
										onclick={() => navigateTo(node.to!)}
									>
										<Icon />
										<span>{getMenuLabel(node, t)}</span>
									</Sidebar.MenuButton>
								</Sidebar.MenuItem>
							{/if}
						{/each}
					{/if}
				</Sidebar.Menu>
			</Sidebar.GroupContent>
		</Sidebar.Group>
	</Sidebar.Content>

	<Sidebar.Footer class="border-t border-sidebar-border p-0">
		<div class="flex flex-col gap-1 px-2 py-2">
			{#each SIDEBAR_LINKS as link (link.labelKey)}
				{@const LinkIcon = link.icon}
				<a
					href={link.href}
					rel="noopener noreferrer"
					target="_blank"
					title={t(link.labelKey)}
					class="flex h-8 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
				>
					<LinkIcon class="size-4 shrink-0" />
					<span class="truncate group-data-[collapsible=icon]:hidden">{t(link.labelKey)}</span>
				</a>
			{/each}
		</div>
		<SidebarUser {collapsed} />
	</Sidebar.Footer>
</Sidebar.Root>
