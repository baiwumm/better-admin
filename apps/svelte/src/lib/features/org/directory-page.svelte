<script lang="ts">
	import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
	import { fromStore, toStore } from 'svelte/store';
	import { createTable } from '@tanstack/svelte-table';
	import type { PaginationState, Updater } from '@tanstack/svelte-table';
	import { toast } from 'svelte-sonner';
	import { goto } from '$app/navigation';
	import { page as appPage } from '$app/state';
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import Download from '@lucide/svelte/icons/download';
	import FilterX from '@lucide/svelte/icons/filter-x';
	import type { DeptTreeNode, DirectoryEntry } from '#lib/api-types.js';
	import DataTable from '#lib/components/common/data-table/data-table.svelte';
	import DataTableFilterSelect from '#lib/components/common/data-table/data-table-filter-select.svelte';
	import DataTableSearch from '#lib/components/common/data-table/data-table-search.svelte';
	import DataTableSearchReset from '#lib/components/common/data-table/data-table-search-reset.svelte';
	import DataTableToolbar from '#lib/components/common/data-table/data-table-toolbar.svelte';
	import { authStore } from '#lib/stores/auth-store.svelte.js';
	import { buildColumnSettingKey } from '#lib/components/common/data-table/column-setting.js';
	import type { AppColumnDef } from '#lib/components/common/data-table/table-types.js';
	import { appTableFeatures } from '#lib/components/common/data-table/table-types.js';
	import UserInfo from '#lib/components/user-info.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { useMenuPermissions } from '#lib/hooks/use-permissions.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { useListQuery } from '#lib/list/use-list-query.svelte.js';
	import { DEPTS_TREE_QUERY_KEY, fetchDeptTree } from './dept-api.js';
	import { DIRECTORY_QUERY_KEY } from './directory-api.js';
	import {
		DIRECTORY_EXPORT_MAX_ROWS,
		DirectoryExportLimitError,
		exportDirectoryExcel
	} from './directory-export.js';
	import { directoryListStore } from './directory-list-store.svelte.js';
	import DeptTreePanel from './dept-tree-panel.svelte';

	/**
	 * 人员通讯录页（对齐 React 端 DirectoryPage，契约 v1.6.0 阶段 2）：左树右表布局。
	 *
	 * - 左栏组织树点击即筛选（该组织及全部下级组织的人员，递归），
	 *   工具栏清除按钮进入「全部人员」；
	 * - 组织筛选与 URL Query 双向同步（/org/directory?deptId=xxx）：
	 *   架构图谱节点点击跳转的落点，刷新 / 分享 / 前进后退稳定；
	 * - 在职状态缺省 employed（离职人员默认不展示）；可显式筛选离职 / 全部；
	 * - 工具栏支持导出当前筛选结果为 Excel（分页批量汇总）。
	 */
	const permissions = useMenuPermissions();

	const treeOptions = toStore(() => ({
		queryKey: DEPTS_TREE_QUERY_KEY,
		queryFn: fetchDeptTree,
		placeholderData: keepPreviousData,
		staleTime: 0
	}));
	const treeQuery = createQuery(treeOptions);
	const treeState = fromStore(treeQuery);
	const tree = $derived<DeptTreeNode[]>(treeState.current.data ?? []);

	const list = useListQuery<
		DirectoryEntry,
		{ deptId: string | null; employmentStatus: string | null }
	>({
		store: directoryListStore,
		queryKeyPrefix: DIRECTORY_QUERY_KEY,
		path: '/org/directory',
		// 后端搜索参数名为 keyword（/org/* 统一命名）
		searchParam: 'keyword',
		buildFilters: (f) => ({
			...(f.deptId ? { deptId: f.deptId } : {}),
			// FilterSelect 首项「全部」(null) 映射后端 all；store 默认 employed
			employmentStatus: f.employmentStatus ?? 'all'
		})
	});

	const filters = $derived(directoryListStore.filters);
	const page = $derived(directoryListStore.page);
	const pageSize = $derived(directoryListStore.pageSize);
	const search = $derived(directoryListStore.search);

	// 模块级 store 会跨页面保留搜索词，输入框初值必须回填
	let searchInput = $state(directoryListStore.search);
	const searchDirty = $derived(searchInput.trim() !== search);

	// URL Query → 列表 store（图谱跳转 / 刷新 / 前进后退恢复组织筛选）；
	// 仅在当前路由为通讯录页时响应（保活实例不跟随其它路由的 URL）。
	// pendingDeptId 标记由页面 UI 发起、goto 尚未落定 URL 的同步，避免 effect 用旧 URL 反向覆盖。
	let pendingDeptId: string | null | undefined = undefined;

	// SvelteKit 3 浅路由语义：page.url 始终是实际渲染页面的地址，
	// goto(..., { shallow: true }) 后的用户可见地址在 page.shallow.url（未进入浅路由时为 null）
	const visibleUrl = $derived(appPage.shallow?.url ?? appPage.url);

	$effect(() => {
		if (appPage.url.pathname !== '/org/directory') return;

		const rawDeptId = visibleUrl.searchParams.get('deptId');
		const urlDeptId = rawDeptId || null;

		if (pendingDeptId !== undefined) return;

		if (directoryListStore.filters.deptId !== urlDeptId) {
			directoryListStore.setFilters({ deptId: urlDeptId });
		}
	});

	function syncDeptIdToUrl(deptId: string | null) {
		const params = new SvelteURLSearchParams(visibleUrl.searchParams.toString());

		if (deptId) {
			params.set('deptId', deptId);
		} else {
			params.delete('deptId');
		}

		const qs = params.toString();
		pendingDeptId = deptId;

		void goto(`/org/directory${qs ? `?${qs}` : ''}`, {
			replace: true,
			shallow: true,
			reset: false
		}).finally(() => {
			if (pendingDeptId === deptId) pendingDeptId = undefined;
		});
	}

	function applySearch() {
		list.submitSearch(searchInput.trim());
	}

	function resetFilters() {
		searchInput = '';
		directoryListStore.reset();
		syncDeptIdToUrl(null);
	}

	function selectDept(node: DeptTreeNode) {
		directoryListStore.setFilters({ deptId: node.id });
		syncDeptIdToUrl(node.id);
	}

	function clearDeptFilter() {
		directoryListStore.setFilters({ deptId: null });
		syncDeptIdToUrl(null);
	}

	// ---------------- 导出 Excel（write-excel-file 触发时动态加载） ----------------
	let isExporting = $state(false);

	function handleExport() {
		if (isExporting) return;
		isExporting = true;

		const sorting = directoryListStore.sorting;
		const sortField = sorting[0]?.id;
		const task = exportDirectoryExcel({
			params: {
				keyword: search || undefined,
				deptId: filters.deptId ?? undefined,
				employmentStatus: filters.employmentStatus ?? 'all',
				...(sortField
					? {
							sort: sortField,
							order: sorting[0].desc ? ('desc' as const) : ('asc' as const)
						}
					: {})
			}
		});

		toast.promise(task, {
			error: (error: unknown) =>
				error instanceof DirectoryExportLimitError
					? t('features.directory.export.limitExceeded', { max: DIRECTORY_EXPORT_MAX_ROWS })
					: error instanceof Error
						? error.message
						: String(error),
			loading: t('features.directory.export.loading'),
			success: (count: number) => t('features.directory.export.success', { count })
		});
		void task.then(
			() => {
				isExporting = false;
			},
			() => {
				isExporting = false;
			}
		);
	}

	const employmentOptions = $derived([
		// FilterSelect 自带头项「全部」（null → 后端 all），选项只给两个具体状态
		{ value: 'employed', label: t('features.directory.filter.employed') },
		{ value: 'resigned', label: t('features.directory.filter.resigned') }
	]);

	const columns = $derived<AppColumnDef<DirectoryEntry>[]>([
		{
			id: 'displayName',
			accessorFn: (row: DirectoryEntry) => row.displayName,
			enableSorting: true,
			header: t('features.directory.column.name')
		},
		{
			id: 'employeeNo',
			accessorFn: (row: DirectoryEntry) => row.employeeNo ?? '',
			enableSorting: true,
			header: t('features.directory.column.employeeNo')
		},
		{ id: 'deptPath', enableSorting: false, header: t('features.directory.column.dept') },
		{ id: 'mainPostName', enableSorting: false, header: t('features.directory.column.mainPost') },
		{ id: 'phone', enableSorting: false, header: t('features.directory.column.phone') },
		{ id: 'email', enableSorting: false, header: t('features.directory.column.email') },
		{
			id: 'entryDate',
			accessorFn: (row: DirectoryEntry) => row.entryDate ?? '',
			enableSorting: true,
			header: t('features.directory.column.entryDate')
		},
		{
			id: 'employmentStatus',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.directory.column.status')
		}
	]);

	const columnSettingKey = $derived(
		authStore.user ? buildColumnSettingKey(authStore.user.id, '/org/directory') : undefined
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
			},
			get sorting() {
				return directoryListStore.sorting;
			}
		},
		onPaginationChange: (updater: Updater<PaginationState>) => {
			const current: PaginationState = { pageIndex: page - 1, pageSize };
			const next: PaginationState = typeof updater === 'function' ? updater(current) : updater;

			if (next.pageSize !== pageSize) {
				directoryListStore.setPageSize(next.pageSize);
			} else {
				directoryListStore.setPage(next.pageIndex + 1);
			}
		},
		onSortingChange: (updater) => {
			const current = directoryListStore.sorting;

			directoryListStore.setSorting(typeof updater === 'function' ? updater(current) : updater);
		}
	});
</script>

<div class="flex w-full flex-col pb-8">
	<div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
		<!-- 左栏：组织树面板（与组织管理共用 DeptTreePanel；树点击即筛选组织及下级） -->
		<DeptTreePanel
			emptyTitle={t('features.depts.tree.empty')}
			isLoading={treeState.current.isLoading}
			nodes={tree}
			selectedId={filters.deptId}
			onSelect={selectDept}
		>
			{#snippet headerAction()}
				{#if filters.deptId}
					<Button
						size="icon-sm"
						variant="ghost"
						aria-label={t('features.directory.filter.showAll')}
						onclick={clearDeptFilter}
					>
						<FilterX />
					</Button>
				{/if}
			{/snippet}
		</DeptTreePanel>

		<!-- 右栏：人员列表 -->
		<div class="flex min-w-0 flex-col">
			<DataTableToolbar {table} {columnSettingKey}>
				<DataTableSearch
					class="w-56"
					placeholder={t('features.directory.search.placeholder')}
					ariaLabel={t('features.directory.search.placeholder')}
					bind:value={searchInput}
					onsubmit={applySearch}
				/>
				<DataTableFilterSelect
					ariaLabel={t('features.directory.filter.employment')}
					options={employmentOptions}
					placeholder={t('features.directory.column.status')}
					value={filters.employmentStatus}
					onChange={(value: string | null) =>
						directoryListStore.setFilters({ employmentStatus: value })}
				/>
				<DataTableSearchReset
					canReset={searchDirty ||
						search !== '' ||
						Boolean(filters.deptId) ||
						filters.employmentStatus !== 'employed'}
					isFetching={list.isFetching}
					onReset={resetFilters}
					onSearch={applySearch}
				/>
				{#if permissions.canExport}
					<Button size="sm" variant="outline" disabled={isExporting} onclick={handleExport}>
						{#if isExporting}
							<Spinner data-icon="inline-start" />
						{:else}
							<Download data-icon="inline-start" />
						{/if}
						{t('features.directory.export.button')}
					</Button>
				{/if}
			</DataTableToolbar>

			<DataTable
				ariaLabel={t('menu.pageTitle.directory')}
				class="w-full"
				contentClassName="min-w-225"
				isError={list.isError}
				isLoading={list.isLoading || list.isFetching}
				{table}
				total={list.pagination.total}
				{page}
				{pageSize}
				onPageChange={(next: number) => directoryListStore.setPage(next)}
				onPageSizeChange={(next: number) => directoryListStore.setPageSize(next)}
				onRetry={() => void list.refetch()}
				cell={rowCell}
			/>
		</div>
	</div>
</div>

{#snippet rowCell({
	cell,
	row
}: {
	cell: { column: { id: string } };
	row: { original: DirectoryEntry };
})}
	{@const entry = row.original}
	{#if cell.column.id === 'displayName'}
		<UserInfo subtitle="username" user={entry} />
	{:else if cell.column.id === 'employeeNo'}
		<span class="font-mono text-sm">{entry.employeeNo ?? '—'}</span>
	{:else if cell.column.id === 'deptPath'}
		<span class="text-sm">{entry.deptPath ?? '—'}</span>
	{:else if cell.column.id === 'mainPostName'}
		<span class="text-sm">{entry.mainPostName ?? '—'}</span>
	{:else if cell.column.id === 'phone'}
		<span class="text-sm">{entry.phone ?? '—'}</span>
	{:else if cell.column.id === 'email'}
		<span class="text-sm">{entry.email ?? '—'}</span>
	{:else if cell.column.id === 'entryDate'}
		<span class="text-sm">{entry.entryDate ?? '—'}</span>
	{:else if cell.column.id === 'employmentStatus'}
		<Badge variant={entry.employmentStatus === 'employed' ? 'secondary' : 'destructive'}>
			{t(
				entry.employmentStatus === 'employed'
					? 'features.directory.filter.employed'
					: 'features.directory.filter.resigned'
			)}
		</Badge>
	{/if}
{/snippet}
