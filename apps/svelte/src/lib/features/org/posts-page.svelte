<script lang="ts">
	import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
	import { fromStore, toStore } from 'svelte/store';
	import { createTable } from '@tanstack/svelte-table';
	import type { PaginationState, Updater } from '@tanstack/svelte-table';
	import { toast } from 'svelte-sonner';
	import MoreHorizontal from '@lucide/svelte/icons/more-horizontal';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import type { DeptTreeNode, Post } from '#lib/api-types.js';
	import ConfirmDialog from '#lib/components/common/confirm-dialog.svelte';
	import DataTable from '#lib/components/common/data-table/data-table.svelte';
	import DataTableFilterSelect from '#lib/components/common/data-table/data-table-filter-select.svelte';
	import DataTableSearch from '#lib/components/common/data-table/data-table-search.svelte';
	import DataTableSearchReset from '#lib/components/common/data-table/data-table-search-reset.svelte';
	import DataTableToolbar from '#lib/components/common/data-table/data-table-toolbar.svelte';
	import { authStore } from '#lib/stores/auth-store.svelte.js';
	import { buildColumnSettingKey } from '#lib/components/common/data-table/column-setting.js';
	import type { AppColumnDef } from '#lib/components/common/data-table/table-types.js';
	import { appTableFeatures } from '#lib/components/common/data-table/table-types.js';
	import DeptTreeSelect from '#lib/components/common/dept-tree-select.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { useMenuPermissions } from '#lib/hooks/use-permissions.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { useListQuery } from '#lib/list/use-list-query.svelte.js';
	import { queryClient } from '#lib/query-client.js';
	import { DEPTS_TREE_QUERY_KEY, fetchDeptTree } from './dept-api.js';
	import { POSTS_LIST_QUERY_KEY, deletePost, getPostErrorMessage } from './post-api.js';
	import PostFormDialog from './post-form-dialog.svelte';
	import PostMembersDrawer from './post-members-drawer.svelte';
	import { postsListStore } from './posts-list-store.svelte.js';

	/**
	 * 岗位管理页（对齐 React 端 PostsPage，契约 v1.6.0 阶段 2）：筛选区 + 服务端分页表格。
	 *
	 * - 筛选：所属组织（DeptTreeSelect，含下级组织的岗位）+ 关键词 + 类别 + 状态；
	 * - 列表状态入 feature store（keepAlive 友好），由 useListQuery 装配；
	 * - 组织树复用 GET /org/depts/tree 查询缓存（与组织管理页同 key）；
	 * - 「在职人数」列点击打开成员穿透抽屉；删除由后端在职校验 409 拦截。
	 */
	type PostFormMode = 'create' | 'edit';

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
		Post,
		{ deptId: string | null; category: string | null; status: string | null }
	>({
		store: postsListStore,
		queryKeyPrefix: POSTS_LIST_QUERY_KEY,
		path: '/org/posts',
		// 后端搜索参数名为 keyword（/org/* 统一命名）
		searchParam: 'keyword',
		buildFilters: (f) => ({
			...(f.deptId ? { deptId: f.deptId } : {}),
			...(f.category ? { category: f.category } : {}),
			...(f.status ? { status: f.status } : {})
		})
	});

	const filters = $derived(postsListStore.filters);
	const page = $derived(postsListStore.page);
	const pageSize = $derived(postsListStore.pageSize);
	const search = $derived(postsListStore.search);

	// 模块级 store 会跨页面保留搜索词，输入框初值必须回填
	let searchInput = $state(postsListStore.search);
	const searchDirty = $derived(searchInput.trim() !== search);

	const categoryOptions = $derived(
		(['management', 'professional', 'production'] as const).map((value) => ({
			value,
			label: t(`features.posts.category.${value}`)
		}))
	);
	const statusOptions = $derived([
		{ value: 'enabled', label: t('features.posts.status.enabled') },
		{ value: 'disabled', label: t('features.posts.status.disabled') }
	]);

	let formOpen = $state(false);
	let formMode = $state<PostFormMode>('create');
	let formPost = $state<Post | null>(null);
	let membersOpen = $state(false);
	let membersTarget = $state<Post | null>(null);
	let deleteOpen = $state(false);
	let deleteTarget = $state<Post | null>(null);
	let deletePending = $state(false);

	function applySearch() {
		list.submitSearch(searchInput.trim());
	}

	function resetFilters() {
		searchInput = '';
		postsListStore.reset();
	}

	function invalidateList() {
		void queryClient.invalidateQueries({ queryKey: POSTS_LIST_QUERY_KEY });
		// 组织/用户侧的岗位计数与通讯录主岗随岗位变化，一并失效
		void queryClient.invalidateQueries({ queryKey: DEPTS_TREE_QUERY_KEY });
	}

	function openForm(mode: PostFormMode, post: Post | null) {
		formMode = mode;
		formPost = post;
		formOpen = true;
	}

	function openMembers(post: Post) {
		membersTarget = post;
		membersOpen = true;
	}

	function openDelete(post: Post) {
		deleteTarget = post;
		deleteOpen = true;
	}

	async function confirmDelete() {
		if (!deleteTarget) return;
		deletePending = true;

		try {
			await deletePost(deleteTarget.id);
		} catch (error) {
			toast.error(getPostErrorMessage(error));
			throw error;
		} finally {
			deletePending = false;
		}

		invalidateList();
		toast.success(t('features.posts.message.deleted'));
	}

	const columns = $derived<AppColumnDef<Post>[]>([
		{
			id: 'name',
			accessorFn: (row: Post) => row.name,
			enableSorting: true,
			header: t('features.posts.column.name')
		},
		{ id: 'deptPath', enableSorting: false, header: t('features.posts.column.dept') },
		{
			id: 'category',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.posts.column.category')
		},
		{
			id: 'rank',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.posts.column.rank')
		},
		{
			id: 'userCount',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.posts.column.userCount')
		},
		{
			id: 'status',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.posts.column.status')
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
		authStore.user ? buildColumnSettingKey(authStore.user.id, '/org/posts') : undefined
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
				return postsListStore.sorting;
			}
		},
		onPaginationChange: (updater: Updater<PaginationState>) => {
			const current: PaginationState = { pageIndex: page - 1, pageSize };
			const next: PaginationState = typeof updater === 'function' ? updater(current) : updater;

			if (next.pageSize !== pageSize) {
				postsListStore.setPageSize(next.pageSize);
			} else {
				postsListStore.setPage(next.pageIndex + 1);
			}
		},
		onSortingChange: (updater) => {
			const current = postsListStore.sorting;

			postsListStore.setSorting(typeof updater === 'function' ? updater(current) : updater);
		}
	});
</script>

<div class="flex w-full flex-col pb-8">
	<DataTableToolbar {table} {columnSettingKey}>
		<div class="w-56">
			<DeptTreeSelect
				ariaLabel={t('features.posts.filter.dept')}
				class="w-full"
				{tree}
				value={filters.deptId ?? ''}
				onChange={(deptId: string) => postsListStore.setFilters({ deptId: deptId || null })}
			/>
		</div>
		<DataTableFilterSelect
			ariaLabel={t('features.posts.filter.category')}
			options={categoryOptions}
			placeholder={t('features.posts.column.category')}
			value={filters.category}
			onChange={(value: string | null) => postsListStore.setFilters({ category: value })}
		/>
		<DataTableFilterSelect
			ariaLabel={t('features.posts.filter.status')}
			options={statusOptions}
			placeholder={t('features.posts.column.status')}
			value={filters.status}
			onChange={(value: string | null) => postsListStore.setFilters({ status: value })}
		/>
		<DataTableSearch
			class="w-56"
			placeholder={t('features.posts.search.placeholder')}
			ariaLabel={t('features.posts.search.placeholder')}
			bind:value={searchInput}
			onsubmit={applySearch}
		/>
		<DataTableSearchReset
			canReset={searchDirty ||
				search !== '' ||
				Boolean(filters.deptId) ||
				Boolean(filters.category) ||
				Boolean(filters.status)}
			isFetching={list.isFetching}
			onReset={resetFilters}
			onSearch={applySearch}
		/>
		{#if permissions.canAdd}
			<Button size="sm" variant="outline" onclick={() => openForm('create', null)}>
				<Plus data-icon="inline-start" />
				{t('features.posts.action.add')}
			</Button>
		{/if}
	</DataTableToolbar>

	<DataTable
		ariaLabel={t('menu.pageTitle.posts')}
		class="w-full"
		contentClassName="min-w-215"
		isError={list.isError}
		isLoading={list.isLoading || list.isFetching}
		{table}
		total={list.pagination.total}
		{page}
		{pageSize}
		onPageChange={(next: number) => postsListStore.setPage(next)}
		onPageSizeChange={(next: number) => postsListStore.setPageSize(next)}
		onRetry={() => void list.refetch()}
		cell={rowCell}
	/>

	<PostFormDialog
		bind:open={formOpen}
		mode={formMode}
		post={formPost}
		{tree}
		onSaved={invalidateList}
	/>

	<PostMembersDrawer bind:open={membersOpen} post={membersTarget} />

	<ConfirmDialog
		bind:open={deleteOpen}
		destructive
		confirmKeyword={deleteTarget?.name}
		confirmText={t('common.delete')}
		description={t('features.posts.message.deleteDesc', { name: deleteTarget?.name ?? '' })}
		keywordLabel={t('features.posts.message.deleteKeyword')}
		title={t('features.posts.message.deleteTitle')}
		isLoading={deletePending}
		onConfirm={confirmDelete}
	/>
</div>

{#snippet rowCell({ cell, row }: { cell: { column: { id: string } }; row: { original: Post } })}
	{@const post = row.original}
	{#if cell.column.id === 'name'}
		<span class="text-sm font-medium">{post.name}</span>
	{:else if cell.column.id === 'deptPath'}
		<span class="text-sm">{post.deptPath || '—'}</span>
	{:else if cell.column.id === 'category'}
		<Badge variant="secondary">{t(`features.posts.category.${post.category}`)}</Badge>
	{:else if cell.column.id === 'rank'}
		<span class="font-mono text-sm">{post.rank || '—'}</span>
	{:else if cell.column.id === 'userCount'}
		<Button
			type="button"
			variant="ghost"
			size="sm"
			class="h-auto px-2 py-1 underline-offset-4 hover:underline"
			onclick={() => openMembers(post)}
		>
			{post.userCount}
		</Button>
	{:else if cell.column.id === 'status'}
		<Badge variant={post.status === 'enabled' ? 'secondary' : 'destructive'}>
			{t(
				post.status === 'enabled'
					? 'features.posts.status.enabled'
					: 'features.posts.status.disabled'
			)}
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
							<DropdownMenu.Item onSelect={() => openForm('edit', post)}>
								<Pencil class="size-4 text-muted-foreground" />
								{t('common.edit')}
							</DropdownMenu.Item>
						{/if}
						{#if permissions.canDelete}
							<DropdownMenu.Item variant="destructive" onSelect={() => openDelete(post)}>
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
