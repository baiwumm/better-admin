<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { fromStore } from 'svelte/store';
	import { createTable } from '@tanstack/svelte-table';
	import type { PaginationState, Updater } from '@tanstack/svelte-table';
	import Eye from '@lucide/svelte/icons/eye';
	import MoreHorizontal from '@lucide/svelte/icons/more-horizontal';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import type { Log } from '#lib/api-types.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import ConfirmDialog from '#lib/components/common/confirm-dialog.svelte';
	import DataTable from '#lib/components/common/data-table/data-table.svelte';
	import DataTableBulkActions from '#lib/components/common/data-table/data-table-bulk-actions.svelte';
	import DataTableFilterSelect from '#lib/components/common/data-table/data-table-filter-select.svelte';
	import DataTableSearch from '#lib/components/common/data-table/data-table-search.svelte';
	import DataTableSearchReset from '#lib/components/common/data-table/data-table-search-reset.svelte';
	import DataTableToolbar from '#lib/components/common/data-table/data-table-toolbar.svelte';
	import { authStore } from '#lib/stores/auth-store.svelte.js';
	import { buildColumnSettingKey } from '#lib/components/common/data-table/column-setting.js';
	import type { AppColumnDef } from '#lib/components/common/data-table/table-types.js';
	import { appTableFeatures } from '#lib/components/common/data-table/table-types.js';
	import UserInfo from '#lib/components/user-info.svelte';
	import { dictItemsQueryKey, fetchDictItems } from '#lib/features/dicts/dict-api.js';
	import {
		LOGS_QUERY_KEY,
		batchDeleteLogs,
		deleteLog,
		getLogErrorMessage,
		logOperator
	} from './log-api.js';
	import LogDetailDrawer from './log-detail-drawer.svelte';
	import { LOG_TYPE_VALUES, isLogType, logTypeColor, logTypeLabel } from './log-type.js';
	import { logsListStore } from './logs-list-store.svelte.js';
	import { useMenuPermissions } from '#lib/hooks/use-permissions.svelte.js';
	import { useListQuery } from '#lib/list/use-list-query.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { formatDateTime } from '#lib/format-date.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';
	import { queryClient } from '#lib/query-client.js';
	import { toast } from 'svelte-sonner';

	/**
	 * 日志管理页（对齐 React 端 LogsPage）：服务端分页列表（page/pageSize/search/type）
	 * + 详情抽屉 + 单条/批量删除；类型筛选与显示名以字典 log_type 为真源并支持内置降级。
	 */
	const permissions = useMenuPermissions();
	const list = useListQuery<Log, { type: string | null }>({
		store: logsListStore,
		queryKeyPrefix: LOGS_QUERY_KEY,
		path: '/logs',
		buildFilters: (f) => (f.type ? { type: f.type } : {})
	});

	const filters = $derived(logsListStore.filters);
	const page = $derived(logsListStore.page);
	const pageSize = $derived(logsListStore.pageSize);

	// 模块级 store 会跨页面保留搜索词，输入框初值必须回填
	let searchInput = $state(logsListStore.search);
	const search = $derived(logsListStore.search);
	const searchDirty = $derived(searchInput.trim() !== search);

	const logTypeDictQuery = createQuery({
		queryKey: dictItemsQueryKey('log_type'),
		queryFn: () => fetchDictItems('log_type')
	});
	const logTypeDictState = fromStore(logTypeDictQuery);

	const logTypeDictItems = $derived.by(() => {
		const items = logTypeDictState.current.data ?? [];

		return items.filter((item) => item.enabled && isLogType(item.value));
	});

	const typeOptions = $derived.by(() => {
		const source =
			logTypeDictItems.length > 0
				? logTypeDictItems.map((item) => ({ value: item.value }))
				: LOG_TYPE_VALUES.map((value) => ({ value }));

		return source.map((item) => ({
			value: item.value,
			label: logTypeLabel(item.value, logTypeDictItems.length > 0 ? logTypeDictItems : undefined, t)
		}));
	});

	function getTypeLabel(type: string) {
		return logTypeLabel(type, logTypeDictItems.length > 0 ? logTypeDictItems : undefined, t);
	}

	let detailOpen = $state(false);
	let detailLog = $state<Log | null>(null);
	let deleteOpen = $state(false);
	let deleteTarget = $state<Log | null>(null);
	let batchDeleteOpen = $state(false);
	let batchDeleteIds = $state<string[]>([]);

	const columns = $derived<AppColumnDef<Log>[]>([
		{ id: 'select', enableSorting: false, enableHiding: false, header: '' },
		{ id: 'operator', enableSorting: false, header: t('features.logs.column.operator') },
		{
			id: 'type',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.logs.column.type')
		},
		{ id: 'action', enableSorting: false, header: t('features.logs.column.action') },
		{ id: 'ip', enableSorting: false, header: t('features.logs.column.ip') },
		{
			id: 'createdAt',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('common.column.createdAt')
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
		authStore.user ? buildColumnSettingKey(authStore.user.id, '/settings/logs') : undefined
	);

	const table = createTable({
		features: appTableFeatures,
		get columns() {
			return columns;
		},
		get data() {
			return list.data;
		},
		getRowId: (row) => row.id,
		manualPagination: true,
		manualSorting: true,
		get pageCount() {
			return Math.max(1, Math.ceil(list.pagination.total / pageSize));
		},
		state: {
			get pagination() {
				return { pageIndex: page - 1, pageSize };
			}
		},
		onPaginationChange: (updater: Updater<PaginationState>) => {
			const current: PaginationState = { pageIndex: page - 1, pageSize };
			const next: PaginationState = typeof updater === 'function' ? updater(current) : updater;

			if (next.pageSize !== pageSize) {
				logsListStore.setPageSize(next.pageSize);
			} else {
				logsListStore.setPage(next.pageIndex + 1);
			}
		}
	});

	const selectedRows = $derived.by(() => {
		table.atoms.rowSelection.get();

		return table.getSelectedRowModel().rows;
	});

	function applySearch() {
		list.submitSearch(searchInput.trim());
	}

	function resetFilters() {
		searchInput = '';
		logsListStore.reset();
	}

	function invalidateList() {
		void queryClient.invalidateQueries({ queryKey: LOGS_QUERY_KEY });
	}

	async function confirmDelete() {
		if (!deleteTarget) return;
		try {
			await deleteLog(deleteTarget.id);
		} catch (error) {
			toast.error(getLogErrorMessage(error));
			throw error;
		}
		invalidateList();
		table.resetRowSelection();
		toast.success(t('features.logs.message.deleteSuccess'));
	}

	async function confirmBatchDelete() {
		try {
			await batchDeleteLogs(batchDeleteIds);
		} catch (error) {
			toast.error(getLogErrorMessage(error));
			throw error;
		}
		invalidateList();
		table.resetRowSelection();
		toast.success(t('features.logs.message.deleteSuccess'));
	}
</script>

<div class="flex w-full flex-col pb-8">
	<DataTableToolbar {table} {columnSettingKey}>
		<DataTableSearch
			class="w-64"
			placeholder={t('features.logs.searchPlaceholder')}
			ariaLabel={t('features.logs.searchPlaceholder')}
			bind:value={searchInput}
			onsubmit={applySearch}
		/>
		<DataTableFilterSelect
			ariaLabel={t('features.logs.column.type')}
			options={typeOptions}
			placeholder={t('features.logs.column.type')}
			value={filters.type}
			onChange={(value: string | null) => logsListStore.setFilters({ type: value })}
		/>
		<DataTableSearchReset
			canReset={searchDirty || search !== '' || filters.type !== null}
			isFetching={list.isFetching}
			onReset={resetFilters}
			onSearch={applySearch}
		/>
	</DataTableToolbar>

	<DataTable
		ariaLabel={t('menu.pageTitle.logs')}
		class="w-full"
		contentClassName="min-w-205"
		isError={list.isError}
		isLoading={list.isLoading || list.isFetching}
		{table}
		total={list.pagination.total}
		{page}
		{pageSize}
		onPageChange={(next: number) => logsListStore.setPage(next)}
		onPageSizeChange={(next: number) => logsListStore.setPageSize(next)}
		onRetry={() => void list.refetch()}
		cell={rowCell}
	/>

	<DataTableBulkActions
		selectedCount={selectedRows.length}
		onClear={() => table.resetRowSelection()}
	>
		{#if permissions.canBatchDelete}
			<Button
				size="sm"
				variant="destructive"
				onclick={() => {
					batchDeleteIds = selectedRows.map((row) => row.original.id);
					batchDeleteOpen = true;
				}}
			>
				<Trash2 data-icon="inline-start" />
				{t('features.logs.bulk.delete')}
			</Button>
		{/if}
	</DataTableBulkActions>

	<LogDetailDrawer
		bind:open={detailOpen}
		log={detailOpen ? detailLog : null}
		typeLabel={detailLog ? getTypeLabel(detailLog.type) : ''}
	/>

	<ConfirmDialog
		bind:open={deleteOpen}
		destructive
		confirmText={t('common.delete')}
		description={t('features.logs.message.deleteDesc')}
		title={t('features.logs.message.deleteTitle')}
		onConfirm={confirmDelete}
	/>

	<ConfirmDialog
		bind:open={batchDeleteOpen}
		destructive
		confirmKeyword="DELETE"
		confirmText={t('common.delete')}
		description={t('features.logs.message.batchDeleteDesc', { count: batchDeleteIds.length })}
		keywordLabel={t('features.logs.message.batchDeleteKeyword')}
		title={t('features.logs.message.batchDeleteTitle')}
		onConfirm={confirmBatchDelete}
	/>
</div>

{#snippet rowCell({ cell, row }: { cell: { column: { id: string } }; row: { original: Log } })}
	{@const log = row.original}
	{#if cell.column.id === 'operator'}
		<UserInfo user={logOperator(log)} />
	{:else if cell.column.id === 'type'}
		<Badge variant={logTypeColor(log.type)}>{getTypeLabel(log.type)}</Badge>
	{:else if cell.column.id === 'action'}
		<span class="text-sm break-all">{log.action}</span>
	{:else if cell.column.id === 'ip'}
		<span class="text-sm text-muted-foreground">{log.ip ?? '—'}</span>
	{:else if cell.column.id === 'createdAt'}
		<span class="text-sm text-muted-foreground">
			{formatDateTime(log.createdAt, languageStore.language)}
		</span>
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
					<DropdownMenu.Item
						onSelect={() => {
							detailLog = log;
							detailOpen = true;
						}}
					>
						<Eye class="size-4 text-muted-foreground" />
						{t('features.logs.action.detail')}
					</DropdownMenu.Item>
					{#if permissions.canDelete}
						<DropdownMenu.Item
							variant="destructive"
							onSelect={() => {
								deleteTarget = log;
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
