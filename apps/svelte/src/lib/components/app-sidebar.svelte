<script lang="ts">
	import type { Component } from 'svelte';
	import { mode } from 'mode-watcher';
	import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
	import ComponentIcon from '@lucide/svelte/icons/component';
	import House from '@lucide/svelte/icons/house';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import BrandIcon from '#lib/components/brand-icon.svelte';
	import MenuIcon from '#lib/components/menu-icon.svelte';
	import SidebarCollapsedItem from '#lib/components/sidebar-collapsed-item.svelte';
	import SidebarUser from '#lib/components/sidebar-user.svelte';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import * as Sidebar from '#lib/components/ui/sidebar/index.js';
	import { useMenus } from '#lib/hooks/use-menus.js';
	import { t } from '#lib/i18n/index.js';
	import { CONSOLE_MENU_NODE } from '#lib/menu-fetch.js';
	import { getMenuLabel } from '#lib/menu-i18n.js';
	import { findActivePath } from '#lib/menu-utils.js';
	import { filterHiddenMenus } from '#lib/permission.js';
	import { ENV } from '#lib/env.js';
	import { cn } from '#lib/utils.js';
	import type { MenuNode } from '#lib/api-types.js';

	const menusQuery = useMenus();
	const menuTree = $derived($menusQuery.data);
	const isError = $derived($menusQuery.isError);
	const isLoading = $derived($menusQuery.isPending);

	const items = $derived(filterHiddenMenus(isError ? [CONSOLE_MENU_NODE] : (menuTree ?? [])));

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

	// 分组的默认展开配置（仅初始化一次：用户手动折叠后保留其选择）
	$effect(() => {
		for (const node of items) {
			if (node.defaultOpen && expanded[node.id] === undefined) {
				expanded[node.id] = true;
			}
		}
	});

	function toggleGroup(id: string) {
		expanded[id] = !expanded[id];
	}

	function isExternalLink(to: string | null | undefined): to is string {
		return Boolean(to?.startsWith('https://'));
	}

	function handleNavigate(to: string) {
		// 外链（to 以 https:// 开头）新窗口打开；SvelteKit 的 goto 不接受跨域地址
		if (isExternalLink(to)) {
			window.open(to, '_blank', 'noopener,noreferrer');
		} else {
			void goto(to);
		}

		if (sidebar.isMobile) sidebar.setOpenMobile(false);
	}

	function openExternal(url: string) {
		window.open(url, '_blank', 'noopener,noreferrer');
	}

	/** 顶部品牌区技术栈入口（对齐 React 品牌下拉：当前端核心栈官网，新窗口打开） */
	const TECH_STACKS: {
		name: string;
		url: string;
		brand?: 'svelte' | 'typescript' | 'vite' | 'tailwind';
		icon?: Component<{ class?: string }>;
	}[] = [
		{ name: 'Svelte', url: 'https://svelte.dev', brand: 'svelte' },
		{ name: 'shadcn-svelte', url: 'https://www.shadcn-svelte.com', icon: ComponentIcon },
		{ name: 'TypeScript', url: 'https://www.typescriptlang.org', brand: 'typescript' },
		{ name: 'Vite', url: 'https://vite.dev', brand: 'vite' },
		{ name: 'Tailwind CSS', url: 'https://tailwindcss.com', brand: 'tailwind' }
	];

	const SIDEBAR_LINKS = [
		{ labelKey: 'layout.sidebar.docs', href: ENV.docsUrl, icon: BookOpen },
		{ labelKey: 'layout.sidebar.github', href: ENV.repoUrl, brand: 'github' as const },
		{ labelKey: 'layout.sidebar.blog', href: ENV.blogUrl, icon: House }
	] as const;
</script>

<Sidebar.Root collapsible="icon" class="h-dvh">
	<Sidebar.Header class="border-b border-sidebar-border">
		<DropdownMenu.Root>
			<DropdownMenu.Trigger
				class="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-start group-data-[collapsible=icon]:justify-center hover:bg-sidebar-accent data-open:bg-sidebar-accent"
			>
				<img
					alt="Logo"
					class="size-8 shrink-0 rounded-lg"
					src={mode.current === 'dark' ? '/logo-dark.svg' : '/logo.svg'}
				/>
				<span
					class="min-w-0 flex-1 truncate text-base font-bold group-data-[collapsible=icon]:hidden"
				>
					{ENV.appName}
				</span>
				<ChevronsUpDown
					class="size-4 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden"
				/>
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="start" class="min-w-44">
				<DropdownMenu.Group>
					<DropdownMenu.Label>{t('layout.sidebar.techStack')}</DropdownMenu.Label>
					{#each TECH_STACKS as stack (stack.name)}
						<DropdownMenu.Item onSelect={() => openExternal(stack.url)}>
							{#if stack.brand}
								<BrandIcon name={stack.brand} class="size-4 shrink-0 text-muted-foreground" />
							{:else if stack.icon}
								{@const StackIcon = stack.icon}
								<StackIcon class="size-4 shrink-0 text-muted-foreground" />
							{/if}
							<span>{stack.name}</span>
							<ArrowUpRight class="ml-auto size-3.5 shrink-0 text-muted-foreground" />
						</DropdownMenu.Item>
					{/each}
				</DropdownMenu.Group>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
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
						{#each items as node (node.id)}
							<SidebarCollapsedItem {node} {pathname} onNavigate={handleNavigate} />
						{/each}
					{:else}
						{#each items as node (node.id)}
							{@render menuNode(node, 0)}
						{/each}
					{/if}
				</Sidebar.Menu>
			</Sidebar.GroupContent>
		</Sidebar.Group>
	</Sidebar.Content>

	<Sidebar.Footer class="border-t border-sidebar-border p-0">
		<div class="flex flex-col gap-1 px-2 py-2">
			{#each SIDEBAR_LINKS as link (link.labelKey)}
				<a
					href={link.href}
					rel="noopener noreferrer"
					target="_blank"
					title={t(link.labelKey)}
					class="flex h-8 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
				>
					{#if 'brand' in link}
						<BrandIcon name={link.brand} class="size-4 shrink-0" />
					{:else}
						{@const LinkIcon = link.icon}
						<LinkIcon class="size-4 shrink-0" />
					{/if}
					<span class="truncate group-data-[collapsible=icon]:hidden">{t(link.labelKey)}</span>
				</a>
			{/each}
		</div>
		<SidebarUser {collapsed} />
	</Sidebar.Footer>
</Sidebar.Root>

{#snippet menuNode(node: MenuNode, depth: number)}
	{@const visibleChildren = filterHiddenMenus(node.children ?? [])}
	{@const label = getMenuLabel(node, t)}
	{#if visibleChildren.length > 0}
		{#if depth === 0}
			<Sidebar.MenuItem>
				<Sidebar.MenuButton
					isActive={activePath.includes(node.id)}
					aria-expanded={Boolean(expanded[node.id])}
					onclick={() => toggleGroup(node.id)}
				>
					<MenuIcon name={node.icon} />
					<span>{label}</span>
					<ChevronDown
						class={cn(
							'ml-auto size-4 shrink-0 text-muted-foreground transition-transform',
							expanded[node.id] && 'rotate-180'
						)}
					/>
				</Sidebar.MenuButton>
				{#if expanded[node.id]}
					<Sidebar.MenuSub>
						{#each visibleChildren as child (child.id)}
							{@render menuNode(child, depth + 1)}
						{/each}
					</Sidebar.MenuSub>
				{/if}
			</Sidebar.MenuItem>
		{:else}
			<Sidebar.MenuSubItem>
				<Sidebar.MenuSubButton
					isActive={activePath.includes(node.id)}
					aria-expanded={Boolean(expanded[node.id])}
					onclick={() => toggleGroup(node.id)}
				>
					<MenuIcon name={node.icon} />
					<span>{label}</span>
					<ChevronDown
						class={cn(
							'ml-auto size-3.5 shrink-0 text-muted-foreground transition-transform',
							expanded[node.id] && 'rotate-180'
						)}
					/>
				</Sidebar.MenuSubButton>
				{#if expanded[node.id]}
					<Sidebar.MenuSub class="mx-0 w-full">
						{#each visibleChildren as child (child.id)}
							{@render menuNode(child, depth + 1)}
						{/each}
					</Sidebar.MenuSub>
				{/if}
			</Sidebar.MenuSubItem>
		{/if}
	{:else if node.to}
		{#if depth === 0}
			<Sidebar.MenuItem>
				<Sidebar.MenuButton
					isActive={node.to === pathname}
					tooltipContent={label}
					onclick={() => handleNavigate(node.to!)}
				>
					<MenuIcon name={node.icon} />
					<span>{label}</span>
					{#if isExternalLink(node.to)}
						<ArrowUpRight class="ml-auto size-3.5 shrink-0 text-muted-foreground" />
					{/if}
				</Sidebar.MenuButton>
			</Sidebar.MenuItem>
		{:else}
			<Sidebar.MenuSubItem>
				<Sidebar.MenuSubButton
					isActive={node.to === pathname}
					onclick={() => handleNavigate(node.to!)}
				>
					<MenuIcon name={node.icon} />
					<span>{label}</span>
					{#if isExternalLink(node.to)}
						<ArrowUpRight class="ml-auto size-3.5 shrink-0 text-muted-foreground" />
					{/if}
				</Sidebar.MenuSubButton>
			</Sidebar.MenuSubItem>
		{/if}
	{/if}
{/snippet}
