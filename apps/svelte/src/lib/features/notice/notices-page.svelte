<script lang="ts">
	import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
	import { fromStore, toStore } from 'svelte/store';
	import { createTable } from '@tanstack/svelte-table';
	import type { PaginationState, Updater } from '@tanstack/svelte-table';
	import { toast } from 'svelte-sonner';
	import Eye from '@lucide/svelte/icons/eye';
	import MoreHorizontal from '@lucide/svelte/icons/more-horizontal';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import type { DeptTreeNode, Notice, NoticeDetail, NoticeScope } from '#lib/api-types.js';
	import ConfirmDialog from '#lib/components/common/confirm-dialog.svelte';
	import DataTable from '#lib/components/common/data-table/data-table.svelte';
	import DataTableFilterSelect from '#lib/components/common/data-table/data-table-filter-select.svelte';
	import DataTableSearch from '#lib/components/common/data-table/data-table-search.svelte';
	import DataTableSearchReset from '#lib/components/common/data-table/data-table-search-reset.svelte';
	import DataTableToolbar from '#lib/components/common/data-table/data-table-toolbar.svelte';
	import { buildColumnSettingKey } from '#lib/components/common/data-table/column-setting.js';
	import type { AppColumnDef } from '#lib/components/common/data-table/table-types.js';
	import { appTableFeatures } from '#lib/components/common/data-table/table-types.js';
	import UserInfo from '#lib/components/user-info.svelte';
	import * as Avatar from '#lib/components/ui/avatar/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { useMenuPermissions } from '#lib/hooks/use-permissions.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { useListQuery } from '#lib/list/use-list-query.svelte.js';
	import { authStore } from '#lib/stores/auth-store.svelte.js';
	import { dictItemsQueryKey, fetchDictItems } from '#lib/features/dicts/dict-api.js';
	import { getDictItemLabel } from '#lib/stores/dict-store.svelte.js';
	import { formatDateTime } from '#lib/format-date.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';
	import { isSuperAdminOperator } from '#lib/user-protection.js';
	import { queryClient } from '#lib/query-client.js';
	import { DEPTS_TREE_QUERY_KEY, fetchDeptTree } from '../org/dept-api.js';
	import {
		NOTICES_QUERY_KEY,
		deleteNotice,
		getNoticeErrorMessage,
		withdrawNotice
	} from './notice-api.js';
	import NoticeDetailDrawer from './notice-detail-drawer.svelte';
	import { noticesListStore } from './notices-list-store.svelte.js';

	/**
	 * 公告管理页（对齐 React 端 NoticesPage，契约 v1.7.0 阶段 3）：
	 * 服务端分页列表（keyword/status 筛选，含范围人数与已读率）+ 发布/编辑弹窗
	 * （Tiptap 富文本 + 三粒度范围选择器 + 定时发布）+ 详情抽屉（已读/未读 Tab
	 * + 一键催办）+ 撤回/删除。
	 */
	type NoticeFormMode = 'create' | 'edit';

	const SCOPE_TYPE_TAGS = ['dept', 'post', 'user'] as const;
	/** 发布范围摘要单格展示字数上限（超长截断 + 完整提示） */
	const SCOPE_SUMMARY_LIMIT = 20;

	/** 发布范围摘要：按类型分组回填 targetName，组间「；」分隔、组内「、」连接。 */
	function formatScopeSummary(scopes: NoticeScope[] | undefined): string {
		if (!scopes || scopes.length === 0) return '';

		const groups: string[] = [];

		for (const type of SCOPE_TYPE_TAGS) {
			const names = scopes
				.filter((scope) => scope.scopeType === type)
				.map((scope) => scope.targetName ?? t('features.notices.scope.deleted'));

			if (names.length === 0) continue;
			groups.push(`${t(`features.notices.scope.${type}Tag`)}：${names.join('、')}`);
		}

		return groups.join('；');
	}

	const permissions = useMenuPermissions();
	const currentUser = $derived(authStore.user);
	const userId = $derived(currentUser?.id ?? null);
	const currentUserIsSuperAdmin = $derived(isSuperAdminOperator(currentUser));

	const list = useListQuery<Notice, { status: string | null }>({
		store: noticesListStore,
		queryKeyPrefix: NOTICES_QUERY_KEY,
		path: '/notices',
		// 后端标题搜索参数名为 keyword（与 /org/* 系列统一命名）
		searchParam: 'keyword',
		buildFilters: (f) => (f.status ? { status: f.status } : {})
	});

	const filters = $derived(noticesListStore.filters);
	const page = $derived(noticesListStore.page);
	const pageSize = $derived(noticesListStore.pageSize);
	const search = $derived(noticesListStore.search);

	let searchInput = $state(noticesListStore.search);
	const searchDirty = $derived(searchInput.trim() !== search);

	// 状态字典驱动（notice_status：draft/published/withdrawn）
	const statusDictQuery = createQuery({
		queryKey: dictItemsQueryKey('notice_status'),
		queryFn: () => fetchDictItems('notice_status')
	});
	const statusDictState = fromStore(statusDictQuery);
	const statusDict = $derived(statusDictState.current.data ?? []);
	const statusOptions = $derived(
		statusDict.map((item) => ({ value: item.value, label: getDictItemLabel(item, t) }))
	);

	function statusLabel(value: string) {
		const item = statusDict.find((entry) => entry.value === value);

		return item ? getDictItemLabel(item, t) : value;
	}

	// 组织树（发布范围选择器数据源，与组织/岗位页共享缓存）
	const treeOptions = toStore(() => ({
		queryKey: DEPTS_TREE_QUERY_KEY,
		queryFn: fetchDeptTree,
		placeholderData: keepPreviousData,
		staleTime: 0
	}));
	const treeQuery = createQuery(treeOptions);
	const treeState = fromStore(treeQuery);
	const deptTree = $derived<DeptTreeNode[]>(treeState.current.data ?? []);

	let formOpen = $state(false);
	let formMode = $state<NoticeFormMode>('create');
	let formNoticeId = $state<string | null>(null);
	let detailOpen = $state(false);
	let detailTarget = $state<Notice | null>(null);
	let deleteOpen = $state(false);
	let deleteTarget = $state<Notice | null>(null);
	let deletePending = $state(false);

	// 发布/编辑弹窗含 Tiptap 富文本（重依赖）：懒加载，不拖累列表页首屏模块图
	const formDialogImport = import('./notice-form-dialog.svelte');

	function invalidateList() {
		void queryClient.invalidateQueries({ queryKey: NOTICES_QUERY_KEY });
	}

	function isOperator(notice: Notice) {
		return notice.publisherId === userId || currentUserIsSuperAdmin;
	}

	function applySearch() {
		list.submitSearch(searchInput.trim());
	}

	function resetFilters() {
		searchInput = '';
		noticesListStore.reset();
	}

	function openCreate() {
		formMode = 'create';
		formNoticeId = null;
		formOpen = true;
	}

	function openEdit(notice: Notice) {
		formMode = 'edit';
		formNoticeId = notice.id;
		formOpen = true;
	}

	function openDetail(notice: Notice) {
		detailTarget = notice;
		detailOpen = true;
	}

	function openDelete(notice: Notice) {
		deleteTarget = notice;
		deleteOpen = true;
	}

	function handleWithdraw(id: string) {
		const promise = withdrawNotice(id).then((result) => {
			invalidateList();

			return result;
		});

		toast.promise(promise, {
			loading: t('features.notices.action.withdrawing'),
			success: t('features.notices.message.withdrawn'),
			error: (error: unknown) => getNoticeErrorMessage(error)
		});
	}

	async function confirmDelete() {
		if (!deleteTarget) return;
		deletePending = true;

		try {
			await deleteNotice(deleteTarget.id);
		} catch (error) {
			toast.error(getNoticeErrorMessage(error));
			throw error;
		} finally {
			deletePending = false;
		}

		invalidateList();
		toast.success(t('features.notices.message.deleted'));
	}

	const columns = $derived<AppColumnDef<Notice>[]>([
		{
			id: 'title',
			accessorFn: (row: Notice) => row.title,
			enableSorting: true,
			header: t('features.notices.column.title')
		},
		{ id: 'publisherName', enableSorting: false, header: t('features.notices.column.publisher') },
		{
			id: 'status',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.notices.column.status')
		},
		{ id: 'scopes', enableSorting: false, header: t('features.notices.column.scopes') },
		{ id: 'readers', enableSorting: false, header: t('features.notices.column.readers') },
		{ id: 'readRate', enableSorting: false, header: t('features.notices.column.readRate') },
		{
			id: 'publishTime',
			accessorFn: (row: Notice) => row.publishTime,
			enableSorting: true,
			header: t('features.notices.column.publishTime')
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
		authStore.user ? buildColumnSettingKey(authStore.user.id, '/org/notices') : undefined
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
				return noticesListStore.sorting;
			}
		},
		onPaginationChange: (updater: Updater<PaginationState>) => {
			const current: PaginationState = { pageIndex: page - 1, pageSize };
			const next: PaginationState = typeof updater === 'function' ? updater(current) : updater;

			if (next.pageSize !== pageSize) {
				noticesListStore.setPageSize(next.pageSize);
			} else {
				noticesListStore.setPage(next.pageIndex + 1);
			}
		},
		onSortingChange: (updater) => {
			const current = noticesListStore.sorting;

			noticesListStore.setSorting(typeof updater === 'function' ? updater(current) : updater);
		}
	});
</script>

<div class="flex w-full flex-col pb-8">
	<DataTableToolbar {table} {columnSettingKey}>
		<DataTableFilterSelect
			ariaLabel={t('features.notices.filter.status')}
			options={statusOptions}
			placeholder={t('features.notices.column.status')}
			value={filters.status}
			onChange={(value: string | null) => noticesListStore.setFilters({ status: value })}
		/>
		<DataTableSearch
			class="w-56"
			placeholder={t('features.notices.search.placeholder')}
			ariaLabel={t('features.notices.search.placeholder')}
			bind:value={searchInput}
			onsubmit={applySearch}
		/>
		<DataTableSearchReset
			canReset={searchDirty || search !== '' || Boolean(filters.status)}
			isFetching={list.isFetching}
			onReset={resetFilters}
			onSearch={applySearch}
		/>
		{#if permissions.canAdd}
			<Button size="sm" variant="outline" onclick={openCreate}>
				<Plus data-icon="inline-start" />
				{t('features.notices.action.add')}
			</Button>
		{/if}
	</DataTableToolbar>

	<DataTable
		ariaLabel={t('menu.pageTitle.notices')}
		class="w-full"
		contentClassName="min-w-215"
		isError={list.isError}
		isLoading={list.isLoading || list.isFetching}
		{table}
		total={list.pagination.total}
		{page}
		{pageSize}
		onPageChange={(next: number) => noticesListStore.setPage(next)}
		onPageSizeChange={(next: number) => noticesListStore.setPageSize(next)}
		onRetry={() => void list.refetch()}
		cell={rowCell}
	/>

	{#await formDialogImport then { default: NoticeFormDialog }}
		<NoticeFormDialog
			bind:open={formOpen}
			mode={formMode}
			noticeId={formNoticeId}
			tree={deptTree}
			onSaved={invalidateList}
		/>
	{/await}

	<NoticeDetailDrawer bind:open={detailOpen} notice={detailTarget as NoticeDetail | null} />

	<ConfirmDialog
		bind:open={deleteOpen}
		destructive
		confirmKeyword={deleteTarget?.title}
		confirmText={t('common.delete')}
		description={t('features.notices.message.deleteDesc', { title: deleteTarget?.title ?? '' })}
		keywordLabel={t('features.notices.message.deleteKeyword')}
		title={t('features.notices.message.deleteTitle')}
		isLoading={deletePending}
		onConfirm={confirmDelete}
	/>
</div>

{#snippet rowCell({ cell, row }: { cell: { column: { id: string } }; row: { original: Notice } })}
	{@const notice = row.original}
	{#if cell.column.id === 'title'}
		<div class="flex items-center gap-1.5">
			{#if notice.isTop}
				<Badge variant="secondary">{t('features.notices.status.top')}</Badge>
			{/if}
			<span class="max-w-72 truncate text-sm font-medium">{notice.title}</span>
		</div>
	{:else if cell.column.id === 'publisherName'}
		<UserInfo
			user={notice.publisherId && notice.publisherName
				? {
						username: notice.publisherName,
						displayName: notice.publisherName,
						email: notice.publisherEmail,
						avatar: notice.publisherAvatar
					}
				: null}
		/>
	{:else if cell.column.id === 'status'}
		<Badge
			variant={notice.status === 'published'
				? 'secondary'
				: notice.status === 'withdrawn'
					? 'destructive'
					: 'outline'}
		>
			{statusLabel(notice.status)}
		</Badge>
	{:else if cell.column.id === 'scopes'}
		{@const summary = formatScopeSummary(notice.scopes)}
		{#if !summary}
			<span class="text-sm text-muted-foreground">—</span>
		{:else}
			{@const truncated =
				summary.length > SCOPE_SUMMARY_LIMIT
					? `${summary.slice(0, SCOPE_SUMMARY_LIMIT)}…`
					: summary}
			<span class="block max-w-56 truncate text-sm" title={summary} aria-label={summary}>
				{truncated}
			</span>
		{/if}
	{:else if cell.column.id === 'readers'}
		{@const readers = notice.readers ?? []}
		{#if readers.length === 0}
			<span class="text-sm text-muted-foreground">—</span>
		{:else}
			{@const shown = readers.slice(0, 3)}
			{@const extra = Math.max(notice.readCount - shown.length, 0)}
			<div class="flex items-center">
				{#each shown as reader (reader.id)}
					{#key reader.avatar ?? 'fallback'}
						<Avatar.Root
							size="sm"
							class="-ms-2 shrink-0 ring-2 ring-background first:ms-0"
							title={reader.name}
						>
							{#if reader.avatar}
								<Avatar.Image alt={reader.name} src={reader.avatar} />
							{/if}
							<Avatar.Fallback>{reader.name.slice(0, 1)}</Avatar.Fallback>
						</Avatar.Root>
					{/key}
				{/each}
				{#if extra > 0}
					<span
						class="-ms-2 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-muted text-xs text-muted-foreground ring-2 ring-background"
					>
						+{extra}
					</span>
				{/if}
			</div>
		{/if}
	{:else if cell.column.id === 'readRate'}
		{@const rate = notice.readRate}
		{#if rate === null}
			<span class="text-sm text-muted-foreground">—</span>
		{:else}
			{@const percent = Math.round(rate)}
			<div class="flex min-w-32 items-center gap-2">
				<div
					role="progressbar"
					aria-label={t('features.notices.column.readRate')}
					aria-valuenow={percent}
					aria-valuemin={0}
					aria-valuemax={100}
					class="h-2 w-full overflow-hidden rounded-full bg-muted"
				>
					<div class="h-full bg-primary transition-all" style="width: {percent}%"></div>
				</div>
				<span class="shrink-0 text-xs">{percent}%</span>
			</div>
		{/if}
	{:else if cell.column.id === 'publishTime'}
		<span class="text-sm">
			{formatDateTime(notice.publishTime, languageStore.language)}
		</span>
	{:else if cell.column.id === 'actions'}
		{@const operator = isOperator(notice)}
		<DropdownMenu.Root>
			<DropdownMenu.Trigger
				class="inline-flex size-8 items-center justify-center rounded-md hover:bg-muted"
				aria-label={t('common.actions')}
			>
				<MoreHorizontal class="size-4" />
			</DropdownMenu.Trigger>
			<DropdownMenu.Content align="end">
				<DropdownMenu.Group>
					<DropdownMenu.Item onSelect={() => openDetail(notice)}>
						<Eye class="size-4 text-muted-foreground" />
						{t('features.notices.action.detail')}
					</DropdownMenu.Item>
					{#if permissions.canEdit && operator && notice.status !== 'withdrawn'}
						<DropdownMenu.Item onSelect={() => openEdit(notice)}>
							<Pencil class="size-4 text-muted-foreground" />
							{t('common.edit')}
						</DropdownMenu.Item>
					{/if}
					{#if permissions.canEdit && operator && notice.status === 'published'}
						<DropdownMenu.Item onSelect={() => handleWithdraw(notice.id)}>
							<Undo2 class="size-4 text-muted-foreground" />
							{t('features.notices.action.withdraw')}
						</DropdownMenu.Item>
					{/if}
					{#if permissions.canDelete && operator}
						<DropdownMenu.Item variant="destructive" onSelect={() => openDelete(notice)}>
							<Trash2 class="size-4" />
							{t('common.delete')}
						</DropdownMenu.Item>
					{/if}
				</DropdownMenu.Group>
			</DropdownMenu.Content>
		</DropdownMenu.Root>
	{/if}
{/snippet}
