<script lang="ts">
	import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import type { MenuNode } from '#lib/api-types.js';
	import MenuIcon from '#lib/components/menu-icon.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Popover from '#lib/components/ui/popover/index.js';
	import * as Sidebar from '#lib/components/ui/sidebar/index.js';
	import { t } from '#lib/i18n/index.js';
	import { getMenuLabel } from '#lib/menu-i18n.js';
	import { findActivePath } from '#lib/menu-utils.js';
	import { filterHiddenMenus } from '#lib/permission.js';
	import { cn } from '#lib/utils.js';

	/**
	 * 侧边栏折叠态的一级菜单项（对齐 React 端 CollapsedMenuItem）：
	 * - 叶子：图标按钮 + tooltip，点击直接导航；
	 * - 分组：点击图标浮出 Popover 子菜单面板，分组内可继续递归展开多级。
	 */
	let {
		node,
		pathname,
		onNavigate
	}: {
		node: MenuNode;
		pathname: string;
		onNavigate: (to: string) => void;
	} = $props();

	let open = $state(false);
	let subExpanded = $state<Record<string, boolean>>({});

	const children = $derived(filterHiddenMenus(node.children ?? []));
	const hasChildren = $derived(children.length > 0);
	const isActive = $derived(node.to === pathname || findActivePath(children, pathname).length > 0);
	const label = $derived(getMenuLabel(node, t));

	function navigate(to: string) {
		open = false;
		onNavigate(to);
	}
</script>

{#if !hasChildren}
	{#if node.to}
		<Sidebar.MenuItem>
			<Sidebar.MenuButton
				isActive={node.to === pathname}
				tooltipContent={label}
				onclick={() => navigate(node.to!)}
			>
				<MenuIcon name={node.icon} />
				<span>{label}</span>
			</Sidebar.MenuButton>
		</Sidebar.MenuItem>
	{/if}
{:else}
	<Sidebar.MenuItem>
		<Popover.Root bind:open>
			<Popover.Trigger>
				{#snippet child({ props })}
					<Sidebar.MenuButton {...props} {isActive} tooltipContent={label}>
						<MenuIcon name={node.icon} />
						<span>{label}</span>
					</Sidebar.MenuButton>
				{/snippet}
			</Popover.Trigger>
			<Popover.Content side="right" align="start" class="w-64 p-1.5">
				<p class="px-2 py-1 text-xs font-medium text-muted-foreground">{label}</p>
				<div class="flex max-h-[70vh] flex-col gap-0.5 overflow-y-auto">
					{#each children as child (child.id)}
						{@render subNode(child, 0)}
					{/each}
				</div>
			</Popover.Content>
		</Popover.Root>
	</Sidebar.MenuItem>
{/if}

{#snippet subNode(item: MenuNode, depth: number)}
	{@const subChildren = filterHiddenMenus(item.children ?? [])}
	{@const subLabel = getMenuLabel(item, t)}
	{#if subChildren.length > 0}
		<Button
			type="button"
			variant="ghost"
			size="sm"
			class={cn(
				'h-auto w-full justify-start gap-2 px-2 py-1.5 text-start text-sm font-normal hover:bg-sidebar-accent',
				depth > 0 && 'ps-5'
			)}
			aria-expanded={Boolean(subExpanded[item.id])}
			onclick={() => (subExpanded[item.id] = !subExpanded[item.id])}
		>
			<MenuIcon name={item.icon} />
			<span class="flex-1 truncate">{subLabel}</span>
			<ChevronDown
				class={cn('size-3.5 shrink-0 transition-transform', subExpanded[item.id] && 'rotate-180')}
				data-icon="inline-end"
			/>
		</Button>
		{#if subExpanded[item.id]}
			<div class="flex flex-col gap-0.5">
				{#each subChildren as child (child.id)}
					{@render subNode(child, depth + 1)}
				{/each}
			</div>
		{/if}
	{:else if item.to}
		<Button
			type="button"
			variant="ghost"
			size="sm"
			class={cn(
				'h-auto w-full justify-start gap-2 px-2 py-1.5 text-start text-sm font-normal hover:bg-sidebar-accent',
				item.to === pathname && 'bg-sidebar-accent font-medium',
				depth > 0 && 'ps-5'
			)}
			onclick={() => navigate(item.to!)}
		>
			<MenuIcon name={item.icon} />
			<span class="flex-1 truncate">{subLabel}</span>
			{#if item.to.startsWith('https://')}
				<ArrowUpRight class="shrink-0 text-muted-foreground" data-icon="inline-end" />
			{/if}
		</Button>
	{/if}
{/snippet}
