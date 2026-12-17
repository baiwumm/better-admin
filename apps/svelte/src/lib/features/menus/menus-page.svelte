<script lang="ts">
	import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
	import { fromStore, toStore } from 'svelte/store';
	import { createTable } from '@tanstack/svelte-table';
	import { toast } from 'svelte-sonner';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import MoreHorizontal from '@lucide/svelte/icons/more-horizontal';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import type { MenuNode, PermissionItem } from '#lib/api-types.js';
	import ConfirmDialog from '#lib/components/common/confirm-dialog.svelte';
	import DataTable from '#lib/components/common/data-table/data-table.svelte';
	import DataTableSearch from '#lib/components/common/data-table/data-table-search.svelte';
	import DataTableSearchReset from '#lib/components/common/data-table/data-table-search-reset.svelte';
	import DataTableToolbar from '#lib/components/common/data-table/data-table-toolbar.svelte';
	import { authStore } from '#lib/stores/auth-store.svelte.js';
	import { buildColumnSettingKey } from '#lib/components/common/data-table/column-setting.js';
	import type { AppColumnDef } from '#lib/components/common/data-table/table-types.js';
	import { appTableFeatures } from '#lib/components/common/data-table/table-types.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import {
		MENUS_TREE_QUERY_KEY,
		deleteMenu,
		fetchManageMenuTree,
		getMenuErrorMessage
	} from './menu-api.js';
	import MenuFormDialog from './menu-form-dialog.svelte';
	import { MENUS_QUERY_KEY } from '#lib/menu-fetch.js';
	import { useMenuPermissions, usePermissions } from '#lib/hooks/use-permissions.svelte.js';
	import MenuIcon from '#lib/components/menu-icon.svelte';
	import { t } from '#lib/i18n/index.js';
	import { queryClient } from '#lib/query-client.js';
	import { cn } from '#lib/utils.js';

	/**
	 * 菜单管理页（对齐 React 端 MenusPage）：管理用全量菜单树（GET /menus/tree）
	 * 的树形表格 + CRUD；搜索为后端模糊过滤（提交式）；增删改失效导航树与管理树两份缓存。
	 */
	type MenuFormMode = 'create' | 'addChild' | 'edit';

	const permissions = useMenuPermissions();
	const permissionsQuery = usePermissions();
	const permissionItems = $derived<PermissionItem[]>(permissionsQuery.data ?? []);

	let searchInput = $state('');
	let appliedSearch = $state('');

	const treeOptions = toStore(() => ({
		queryKey: [...MENUS_TREE_QUERY_KEY, appliedSearch],
		queryFn: () => fetchManageMenuTree(appliedSearch),
		placeholderData: keepPreviousData,
		staleTime: 0
	}));
	const treeQuery = createQuery(treeOptions);
	const treeState = fromStore(treeQuery);
	const data = $derived<MenuNode[]>(treeState.current.data ?? []);

	const searchDirty = $derived(searchInput.trim() !== appliedSearch);
	const canReset = $derived(searchDirty || appliedSearch !== '');

	let formOpen = $state(false);
	let formMode = $state<MenuFormMode>('create');
	let formNode = $state<MenuNode | null>(null);
	let deleteOpen = $state(false);
	let deleteTarget = $state<MenuNode | null>(null);
	let deletePending = $state(false);

	const columns = $derived<AppColumnDef<MenuNode>[]>([
		{ id: 'label', enableSorting: false, header: t('features.menus.column.name') },
		{ id: 'route', enableSorting: false, header: t('features.menus.column.route') },
		{
			id: 'permissions',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.menus.column.permissions')
		},
		{
			id: 'keepAlive',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.menus.form.keepAlive')
		},
		{
			id: 'hideInMenu',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.menus.form.hideInMenu')
		},
		{
			id: 'enabled',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.menus.form.enabled')
		},
		{
			id: 'defaultOpen',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.menus.form.defaultOpen')
		},
		{
			id: 'sort',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('common.column.sort')
		},
		{
			id: 'actions',
			enableSorting: false,
			enableHiding: false,
			meta: { align: 'center' },
			header: t('common.actions')
		}
	]);

	const columnSettingKey = $derived(
		authStore.user ? buildColumnSettingKey(authStore.user.id, '/settings/menus') : undefined
	);

	const table = createTable({
		features: appTableFeatures,
		get columns() {
			return columns;
		},
		get data() {
			return data;
		},
		getRowId: (row) => row.id,
		getSubRows: (row) => row.children,
		initialState: { expanded: true },
		manualPagination: true,
		manualSorting: true
	});

	function applySearch() {
		appliedSearch = searchInput.trim();
	}

	function resetSearch() {
		searchInput = '';
		appliedSearch = '';
	}

	function handleSaved() {
		void queryClient.invalidateQueries({
			queryKey: [...MENUS_TREE_QUERY_KEY, appliedSearch],
			exact: true
		});
		void queryClient.invalidateQueries({ queryKey: MENUS_QUERY_KEY, exact: true });
	}

	async function confirmDelete() {
		if (!deleteTarget) return;
		deletePending = true;
		try {
			await deleteMenu(deleteTarget.id);
		} catch (error) {
			toast.error(getMenuErrorMessage(error));
			throw error;
		} finally {
			deletePending = false;
		}
		handleSaved();
		toast.success(t('features.menus.message.deleteSuccess'));
	}

	function openForm(mode: MenuFormMode, node: MenuNode | null) {
		formMode = mode;
		formNode = node;
		formOpen = true;
	}

	function getGrantedPermissions(bitsValue: string) {
		let bits: bigint;

		try {
			bits = BigInt(bitsValue || '0');
		} catch {
			return [];
		}
		if (bits === 0n) return [];

		return permissionItems
			.filter((item) => {
				const itemBits = BigInt(item.bits);

				return itemBits !== 0n && (bits & itemBits) === itemBits;
			})
			.map((item) => {
				const key = `features.permissions.items.${item.value}`;
				const name = t(key);

				return { displayName: name === key ? item.label : name, icon: item.icon };
			});
	}
</script>

<div class="flex w-full flex-col pb-8">
	<DataTableToolbar {table} {columnSettingKey}>
		<DataTableSearch
			class="w-64"
			bind:value={searchInput}
			placeholder={t('features.menus.searchPlaceholder')}
			ariaLabel={t('features.menus.searchPlaceholder')}
			onsubmit={applySearch}
		/>
		<DataTableSearchReset
			{canReset}
			isFetching={treeState.current.isFetching}
			onReset={resetSearch}
			onSearch={applySearch}
		/>
		{#if permissions.canAdd}
			<Button size="sm" variant="outline" onclick={() => openForm('create', null)}>
				<Plus data-icon="inline-start" />
				{t('features.menus.action.add')}
			</Button>
		{/if}
	</DataTableToolbar>

	<DataTable
		ariaLabel={t('menu.pageTitle.menus')}
		class="w-full"
		contentClassName="min-w-215"
		isError={treeState.current.isError}
		isLoading={treeState.current.isLoading || treeState.current.isFetching}
		{table}
		onRetry={() => void treeState.current.refetch()}
		cell={rowCell}
	/>

	<MenuFormDialog
		bind:open={formOpen}
		mode={formMode}
		node={formNode}
		tree={data}
		onSaved={handleSaved}
	/>

	<ConfirmDialog
		bind:open={deleteOpen}
		destructive
		confirmKeyword={deleteTarget?.label}
		confirmText={t('common.delete')}
		description={t('features.menus.message.deleteDesc', {
			label: deleteTarget?.label ?? ''
		})}
		isLoading={deletePending}
		keywordLabel={t('features.menus.message.deleteKeyword')}
		title={t('features.menus.message.deleteTitle')}
		onConfirm={confirmDelete}
	/>
</div>

{#snippet rowCell({
	cell,
	row
}: {
	cell: { column: { id: string } };
	row: {
		original: MenuNode;
		depth: number;
		getCanExpand: () => boolean;
		getIsExpanded: () => boolean;
		getToggleExpandedHandler: () => () => void;
	};
})}
	{@const node = row.original}
	{#if cell.column.id === 'label'}
		<span class="flex items-center gap-2" style={`padding-inline-start: ${row.depth * 12}px`}>
			{#if row.getCanExpand()}
				<Button
					variant="ghost"
					size="icon-sm"
					class="shrink-0"
					aria-label={row.getIsExpanded()
						? t('features.menus.tree.collapse')
						: t('features.menus.tree.expand')}
					onclick={row.getToggleExpandedHandler()}
				>
					<ChevronRight
						class={cn(
							'size-4 text-muted-foreground transition-transform duration-150',
							row.getIsExpanded() && 'rotate-90'
						)}
					/>
				</Button>
			{:else}
				<span class="inline-block size-8 shrink-0"></span>
			{/if}
			<span class="grid size-4 shrink-0 place-items-center">
				<MenuIcon name={node.icon || 'circle'} class="size-4 text-muted-foreground" />
			</span>
			<span class="font-medium">{node.label}</span>
		</span>
	{:else if cell.column.id === 'route'}
		<span class="text-sm text-muted-foreground">{node.to ?? '—'}</span>
	{:else if cell.column.id === 'permissions'}
		{@const granted = getGrantedPermissions(node.permissions)}
		{#if granted.length === 0}
			<span class="text-sm text-muted-foreground">—</span>
		{:else}
			<div class="flex flex-wrap items-center justify-center gap-1">
				{#each granted.slice(0, 2) as perm (perm.displayName)}
					<Badge variant="secondary">{perm.displayName}</Badge>
				{/each}
				{#if granted.length > 2}
					<Badge variant="secondary" title={granted.map((p) => p.displayName).join('、')}>
						+{granted.length - 2}
					</Badge>
				{/if}
			</div>
		{/if}
	{:else if cell.column.id === 'keepAlive' || cell.column.id === 'hideInMenu' || cell.column.id === 'enabled' || cell.column.id === 'defaultOpen'}
		{@const labelKey =
			cell.column.id === 'keepAlive'
				? 'features.menus.form.keepAlive'
				: cell.column.id === 'hideInMenu'
					? 'features.menus.form.hideInMenu'
					: cell.column.id === 'enabled'
						? 'features.menus.form.enabled'
						: 'features.menus.form.defaultOpen'}
		<div class="flex justify-center">
			<Checkbox disabled aria-label={t(labelKey)} checked={Boolean(node[cell.column.id])} />
		</div>
	{:else if cell.column.id === 'sort'}
		<Badge variant="secondary">{node.sort}</Badge>
	{:else if cell.column.id === 'actions'}
		<DropdownMenu.Root>
			<DropdownMenu.Trigger
				class="inline-flex size-8 items-center justify-center rounded-md hover:bg-muted"
				aria-label={t('common.actions')}
			>
				<MoreHorizontal class="size-4" />
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end">
				<DropdownMenu.Group>
					{#if permissions.canEdit}
						<DropdownMenu.Item onSelect={() => openForm('edit', node)}>
							<Pencil class="size-4 text-muted-foreground" />
							{t('common.edit')}
						</DropdownMenu.Item>
					{/if}
					{#if permissions.canAddChild}
						<DropdownMenu.Item onSelect={() => openForm('addChild', node)}>
							<Plus class="size-4 text-muted-foreground" />
							{t('features.menus.action.addChild')}
						</DropdownMenu.Item>
					{/if}
					{#if permissions.canDelete}
						<DropdownMenu.Item
							variant="destructive"
							onSelect={() => {
								deleteTarget = node;
								deleteOpen = true;
							}}
						>
							<Trash2 class="size-4" />
							{t('common.delete')}
						</DropdownMenu.Item>
					{/if}
				</DropdownMenu.Group>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	{/if}
{/snippet}
