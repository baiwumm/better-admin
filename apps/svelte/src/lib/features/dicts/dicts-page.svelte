<script lang="ts">
	import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
	import { fromStore, toStore } from 'svelte/store';
	import { createTable } from '@tanstack/svelte-table';
	import { toast } from 'svelte-sonner';
	import Inbox from '@lucide/svelte/icons/inbox';
	import MoreHorizontal from '@lucide/svelte/icons/more-horizontal';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import type { DictItem, DictType } from '#lib/api-types.js';
	import ConfirmDialog from '#lib/components/common/confirm-dialog.svelte';
	import DataTable from '#lib/components/common/data-table/data-table.svelte';
	import DataTableSearch from '#lib/components/common/data-table/data-table-search.svelte';
	import DataTableSearchReset from '#lib/components/common/data-table/data-table-search-reset.svelte';
	import DataTableToolbar from '#lib/components/common/data-table/data-table-toolbar.svelte';
	import { authStore } from '#lib/stores/auth-store.svelte.js';
	import { buildColumnSettingKey } from '#lib/components/common/data-table/column-setting.js';
	import type { AppColumnDef } from '#lib/components/common/data-table/table-types.js';
	import { appTableFeatures } from '#lib/components/common/data-table/table-types.js';
	import ErrorContent from '#lib/components/common/error-content.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import {
		DICT_TYPES_QUERY_KEY,
		deleteDictItem,
		deleteDictType,
		dictItemsQueryKey,
		fetchDictItems,
		fetchDictTypes,
		getDictErrorMessage
	} from './dict-api.js';
	import DictItemFormDialog from './dict-item-form-dialog.svelte';
	import DictTypeFormDialog from './dict-type-form-dialog.svelte';
	import { useMenuPermissions } from '#lib/hooks/use-permissions.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { queryClient } from '#lib/query-client.js';
	import { dictStore } from '#lib/stores/dict-store.svelte.js';
	import { cn } from '#lib/utils.js';

	/**
	 * 字典管理页（对齐 React 端 DictsPage）：左栏字典类型 + 右栏选中类型的字典项。
	 * 无分页，全量拉取 + 客户端提交式过滤；字典项保存后回填业务字典缓存。
	 */
	const permissions = useMenuPermissions();

	const typesQuery = createQuery({
		queryKey: DICT_TYPES_QUERY_KEY,
		queryFn: fetchDictTypes,
		staleTime: 0
	});
	const typesState = fromStore(typesQuery);
	const types = $derived<DictType[]>(typesState.current.data ?? []);

	let selectedCode = $state<string | null>(null);
	const activeType = $derived(types.find((type) => type.code === selectedCode) ?? types[0] ?? null);

	let typeSearchInput = $state('');
	let typeSearch = $state('');
	const filteredTypes = $derived.by(() => {
		const normalized = typeSearch.trim().toLowerCase();

		if (!normalized) return types;

		return types.filter((type) =>
			[type.code, type.name, type.description ?? ''].some((text) =>
				text.toLowerCase().includes(normalized)
			)
		);
	});

	const itemsOptions = toStore(() => ({
		queryKey: dictItemsQueryKey(activeType?.code ?? ''),
		queryFn: () => fetchDictItems(activeType?.code ?? ''),
		enabled: Boolean(activeType),
		placeholderData: keepPreviousData,
		staleTime: 0
	}));
	const itemsQuery = createQuery(itemsOptions);
	const itemsState = fromStore(itemsQuery);
	const items = $derived<DictItem[]>(itemsState.current.data ?? []);

	let itemSearchInput = $state('');
	let itemSearch = $state('');
	const filteredItems = $derived.by(() => {
		const normalized = itemSearch.trim().toLowerCase();

		if (!normalized) return items;

		return items.filter((item) =>
			[item.value, item.label, item.i18nKey ?? ''].some((text) =>
				text.toLowerCase().includes(normalized)
			)
		);
	});

	const itemSearchDirty = $derived(itemSearchInput.trim() !== itemSearch);
	const canResetItems = $derived(itemSearchDirty || itemSearch !== '');

	let typeDialogOpen = $state(false);
	let typeFormMode = $state<'create' | 'edit'>('create');
	let typeFormTarget = $state<DictType | null>(null);
	let itemDialogOpen = $state(false);
	let itemFormMode = $state<'create' | 'edit'>('create');
	let itemFormTarget = $state<DictItem | null>(null);
	let typeDeleteOpen = $state(false);
	let deleteTypeTarget = $state<DictType | null>(null);
	let itemDeleteOpen = $state(false);
	let deleteItemTarget = $state<DictItem | null>(null);

	const columns = $derived<AppColumnDef<DictItem>[]>([
		{ id: 'label', enableSorting: false, header: t('features.dicts.column.label') },
		{ id: 'value', enableSorting: false, header: t('features.dicts.column.value') },
		{
			id: 'sort',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('common.column.sort')
		},
		{
			id: 'enabled',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.dicts.column.enabled')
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
		authStore.user ? buildColumnSettingKey(authStore.user.id, '/settings/dicts') : undefined
	);

	const table = createTable({
		features: appTableFeatures,
		get columns() {
			return columns;
		},
		get data() {
			return filteredItems;
		},
		manualPagination: true,
		manualSorting: true
	});

	function applyTypeSearch() {
		typeSearch = typeSearchInput.trim();
	}

	function applyItemSearch() {
		itemSearch = itemSearchInput.trim();
	}

	function resetItemSearch() {
		itemSearchInput = '';
		itemSearch = '';
	}

	async function refreshItemsAndSync(code: string) {
		await queryClient.invalidateQueries({ queryKey: dictItemsQueryKey(code), exact: true });
		const fresh = queryClient.getQueryData<DictItem[]>(dictItemsQueryKey(code));

		if (fresh) dictStore.setDict(code, fresh);
	}

	function handleItemSaved() {
		if (activeType) void refreshItemsAndSync(activeType.code);
	}

	async function handleTypeSaved(saved: DictType, mode: 'create' | 'edit') {
		await queryClient.invalidateQueries({ queryKey: DICT_TYPES_QUERY_KEY });
		if (mode === 'create') selectedCode = saved.code;
	}

	async function confirmDeleteType() {
		if (!deleteTypeTarget) return;
		try {
			await deleteDictType(deleteTypeTarget.code);
		} catch (error) {
			toast.error(getDictErrorMessage(error));

			return;
		}
		dictStore.clearDict(deleteTypeTarget.code);
		await queryClient.invalidateQueries({ queryKey: DICT_TYPES_QUERY_KEY });
		toast.success(t('features.dicts.message.typeDeleted'));
	}

	async function confirmDeleteItem() {
		if (!deleteItemTarget) return;
		try {
			await deleteDictItem(deleteItemTarget.id);
		} catch (error) {
			toast.error(getDictErrorMessage(error));

			return;
		}
		if (activeType) await refreshItemsAndSync(activeType.code);
		toast.success(t('features.dicts.message.itemDeleted'));
	}
</script>

<div class="flex w-full flex-col pb-8">
	<div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-[280px_minmax(0,1fr)]">
		<div class="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
			<div class="flex items-center justify-between gap-2">
				<span class="text-sm font-medium">
					{t('features.dicts.type.title')}
					<span class="ms-1 text-muted-foreground">({types.length})</span>
				</span>
				{#if permissions.canAdd}
					<Button
						variant="outline"
						size="icon-sm"
						aria-label={t('features.dicts.type.add')}
						onclick={() => {
							typeFormMode = 'create';
							typeFormTarget = null;
							typeDialogOpen = true;
						}}
					>
						<Plus />
					</Button>
				{/if}
			</div>

			<DataTableSearch
				bind:value={typeSearchInput}
				placeholder={t('features.dicts.type.searchPlaceholder')}
				ariaLabel={t('features.dicts.type.searchPlaceholder')}
				onsubmit={applyTypeSearch}
			/>

			{#if typesState.current.isLoading}
				<div class="flex flex-col gap-1">
					{#each [0, 1, 2, 3, 4] as index (index)}
						<div class="flex flex-col gap-1.5 rounded-lg px-3 py-2">
							<Skeleton class="h-3.5 w-3/5 rounded-md" />
							<Skeleton class="h-3 w-2/5 rounded-md" />
						</div>
					{/each}
				</div>
			{:else if typesState.current.isError}
				<ErrorContent title={t('common.loadError')} action={typesRetryAction} />
			{:else if filteredTypes.length === 0}
				<p class="text-xs text-muted-foreground">
					{t(typeSearch ? 'features.dicts.type.noMatch' : 'features.dicts.type.empty')}
				</p>
			{:else}
				<div class="flex flex-col gap-1">
					{#each filteredTypes as type (type.code)}
						{@const isActive = type.code === activeType?.code}
						<div
							role="button"
							tabindex="0"
							class={cn(
								'group flex w-full cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-start transition-colors',
								isActive ? 'bg-muted' : 'hover:bg-muted/60'
							)}
							onclick={() => (selectedCode = type.code)}
							onkeydown={(event: KeyboardEvent) => {
								if (event.key === 'Enter' || event.key === ' ') {
									event.preventDefault();
									selectedCode = type.code;
								}
							}}
						>
							<div class="min-w-0 flex-1">
								<p class="truncate text-sm font-medium">{type.name}</p>
								<p class="truncate text-xs text-muted-foreground">{type.code}</p>
							</div>
							<div
								class="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100"
							>
								{#if permissions.canEdit}
									<Button
										variant="ghost"
										size="icon-xs"
										aria-label={t('common.edit')}
										onclick={(event: MouseEvent) => {
											event.stopPropagation();
											typeFormMode = 'edit';
											typeFormTarget = type;
											typeDialogOpen = true;
										}}
									>
										<Pencil />
									</Button>
								{/if}
								{#if permissions.canDelete}
									<Button
										variant="ghost"
										size="icon-xs"
										aria-label={t('common.delete')}
										onclick={(event: MouseEvent) => {
											event.stopPropagation();
											deleteTypeTarget = type;
											typeDeleteOpen = true;
										}}
									>
										<Trash2 class="text-destructive" />
									</Button>
								{/if}
							</div>
						</div>
					{/each}
				</div>
			{/if}
		</div>

		<div class="flex min-w-0 flex-col">
			<DataTableToolbar {table} {columnSettingKey}>
				<DataTableSearch
					class="w-64"
					bind:value={itemSearchInput}
					placeholder={t('features.dicts.item.searchPlaceholder')}
					ariaLabel={t('features.dicts.item.searchPlaceholder')}
					onsubmit={applyItemSearch}
				/>
				<DataTableSearchReset
					canReset={canResetItems}
					isFetching={itemsState.current.isFetching}
					onReset={resetItemSearch}
					onSearch={applyItemSearch}
				/>
				{#if permissions.canAdd}
					<Button
						size="sm"
						variant="outline"
						disabled={!activeType}
						onclick={() => {
							itemFormMode = 'create';
							itemFormTarget = null;
							itemDialogOpen = true;
						}}
					>
						<Plus data-icon="inline-start" />
						{t('features.dicts.item.add')}
					</Button>
				{/if}
			</DataTableToolbar>

			<DataTable
				ariaLabel={t('menu.pageTitle.dicts')}
				class="w-full"
				contentClassName="min-w-160"
				emptyState={activeType ? undefined : noSelection}
				isError={itemsState.current.isError}
				isLoading={itemsState.current.isLoading || itemsState.current.isFetching}
				{table}
				onRetry={() => void itemsState.current.refetch()}
				cell={rowCell}
			/>
		</div>
	</div>

	<DictTypeFormDialog
		bind:open={typeDialogOpen}
		mode={typeFormMode}
		type={typeFormTarget}
		onSaved={(saved: DictType, mode: 'create' | 'edit') => void handleTypeSaved(saved, mode)}
	/>

	<DictItemFormDialog
		bind:open={itemDialogOpen}
		mode={itemFormMode}
		typeCode={activeType?.code ?? ''}
		item={itemFormTarget}
		onSaved={handleItemSaved}
	/>

	<ConfirmDialog
		bind:open={typeDeleteOpen}
		destructive
		confirmKeyword={deleteTypeTarget?.code}
		confirmText={t('common.delete')}
		description={t('features.dicts.message.deleteTypeDesc', {
			code: deleteTypeTarget?.code ?? ''
		})}
		keywordLabel={t('features.dicts.message.deleteTypeKeyword')}
		title={t('features.dicts.message.deleteTypeTitle')}
		onConfirm={confirmDeleteType}
	/>

	<ConfirmDialog
		bind:open={itemDeleteOpen}
		destructive
		confirmText={t('common.delete')}
		description={t('features.dicts.message.deleteItemDesc', {
			label: deleteItemTarget?.label ?? ''
		})}
		title={t('features.dicts.message.deleteItemTitle')}
		onConfirm={confirmDeleteItem}
	/>
</div>

{#snippet typesRetryAction()}
	<Button size="sm" onclick={() => void typesState.current.refetch()}>{t('common.retry')}</Button>
{/snippet}

{#snippet noSelection()}
	<div class="flex flex-col items-center justify-center gap-2 py-20 text-muted-foreground">
		<Inbox aria-hidden class="size-10" />
		<p class="text-sm">{t('features.dicts.item.noSelection')}</p>
	</div>
{/snippet}

{#snippet rowCell({ cell, row }: { cell: { column: { id: string } }; row: { original: DictItem } })}
	{@const item = row.original}
	{#if cell.column.id === 'label'}
		<div class="flex flex-col">
			<span class="text-sm font-medium">{item.label}</span>
			{#if item.i18nKey}
				<span class="text-xs text-muted-foreground">{item.i18nKey}</span>
			{/if}
		</div>
	{:else if cell.column.id === 'value'}
		<span class="font-mono text-sm">{item.value}</span>
	{:else if cell.column.id === 'sort'}
		<Badge variant="secondary">{item.sort}</Badge>
	{:else if cell.column.id === 'enabled'}
		<Badge variant={item.enabled ? 'secondary' : 'destructive'}>
			{t(item.enabled ? 'features.dicts.enabled.yes' : 'features.dicts.enabled.no')}
		</Badge>
	{:else if cell.column.id === 'actions'}
		{#if permissions.canEdit || permissions.canDelete}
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
							<DropdownMenu.Item
								onSelect={() => {
									itemFormMode = 'edit';
									itemFormTarget = item;
									itemDialogOpen = true;
								}}
							>
								<Pencil class="size-4 text-muted-foreground" />
								{t('common.edit')}
							</DropdownMenu.Item>
						{/if}
						{#if permissions.canDelete}
							<DropdownMenu.Item
								variant="destructive"
								onSelect={() => {
									deleteItemTarget = item;
									itemDeleteOpen = true;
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
	{/if}
{/snippet}
