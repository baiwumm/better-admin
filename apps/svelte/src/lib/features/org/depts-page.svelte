<script lang="ts">
	import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
	import { fromStore, toStore } from 'svelte/store';
	import { createTable } from '@tanstack/svelte-table';
	import { toast } from 'svelte-sonner';
	import MoreHorizontal from '@lucide/svelte/icons/more-horizontal';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import type { Dept, DeptSortItem, DeptTreeNode } from '#lib/api-types.js';
	import ConfirmDialog from '#lib/components/common/confirm-dialog.svelte';
	import DataTable from '#lib/components/common/data-table/data-table.svelte';
	import { buildColumnSettingKey } from '#lib/components/common/data-table/column-setting.js';
	import DataTableViewOptions from '#lib/components/common/data-table/data-table-view-options.svelte';
	import { authStore } from '#lib/stores/auth-store.svelte.js';
	import type { AppColumnDef } from '#lib/components/common/data-table/table-types.js';
	import { appTableFeatures } from '#lib/components/common/data-table/table-types.js';
	import EmptyContent from '#lib/components/common/empty-content.svelte';
	import ErrorContent from '#lib/components/common/error-content.svelte';
	import UserInfo from '#lib/components/user-info.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { useMenuPermissions } from '#lib/hooks/use-permissions.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { queryClient } from '#lib/query-client.js';
	import {
		DEPTS_TREE_QUERY_KEY,
		deleteDept,
		fetchDeptTree,
		getDeptErrorMessage,
		sortDepts
	} from './dept-api.js';
	import DeptFormDialog from './dept-form-dialog.svelte';
	import DeptTreePanel from './dept-tree-panel.svelte';
	import { deptLeader, findDeptNode } from './dept-tree-utils.js';

	/**
	 * 组织管理页（对齐 React 端 DeptsPage，契约 v1.6.0 阶段 1）：左树右表布局。
	 *
	 * - 数据源统一为全量树查询（GET /org/depts/tree）：左栏树、右栏选中组织
	 *   详情与子组织列表均由树派生，避免树 + 分页双请求的瀑布；
	 * - 同级拖拽整组重编号后提交 PATCH /org/depts/sort，成功后失效树缓存；
	 * - 删除由后端三级校验 409 拦截（HAS_CHILDREN / HAS_POSTS / HAS_ACTIVE_USERS），
	 *   前端二次确认弹窗 + toast 透出。
	 */
	type DeptFormMode = 'create' | 'edit';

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

	let selectedId = $state<string | null>(null);
	const selectedNode = $derived<DeptTreeNode | null>(
		findDeptNode(tree, selectedId) ?? tree[0] ?? null
	);

	let reorderPending = $state(false);

	let formOpen = $state(false);
	let formMode = $state<DeptFormMode>('create');
	let formDept = $state<Dept | null>(null);
	let formParentNode = $state<DeptTreeNode | null>(null);

	let deleteOpen = $state(false);
	let deleteTarget = $state<DeptTreeNode | null>(null);
	let deletePending = $state(false);

	function invalidateTree() {
		void queryClient.invalidateQueries({ queryKey: DEPTS_TREE_QUERY_KEY });
	}

	function openCreateRoot() {
		formMode = 'create';
		formDept = null;
		formParentNode = null;
		formOpen = true;
	}

	function openCreateChild(parent: DeptTreeNode) {
		formMode = 'create';
		formDept = null;
		formParentNode = parent;
		formOpen = true;
	}

	function openEdit(node: Dept | DeptTreeNode) {
		formMode = 'edit';
		formDept = node as Dept;
		formParentNode = null;
		formOpen = true;
	}

	function openDelete(node: DeptTreeNode) {
		deleteTarget = node;
		deleteOpen = true;
	}

	function handleSaved() {
		invalidateTree();
	}

	function handleReorder(items: DeptSortItem[]) {
		reorderPending = true;
		const promise = sortDepts(items).finally(() => {
			reorderPending = false;
			// 成功失败都失效树：失败时回拉服务端真实状态，避免本地残留拖拽后的视觉顺序
			invalidateTree();
		});

		toast.promise(promise, {
			loading: t('features.depts.message.sorting'),
			success: t('features.depts.message.sorted'),
			error: (error: unknown) => getDeptErrorMessage(error)
		});
	}

	async function confirmDelete() {
		if (!deleteTarget) return;
		deletePending = true;

		try {
			await deleteDept(deleteTarget.id);
			invalidateTree();
			toast.success(t('features.depts.message.deleted'));
		} catch (error) {
			toast.error(getDeptErrorMessage(error));
			throw error;
		} finally {
			deletePending = false;
		}
	}

	const columns = $derived<AppColumnDef<DeptTreeNode>[]>([
		{ id: 'name', enableSorting: false, header: t('features.depts.column.name') },
		{ id: 'code', enableSorting: false, header: t('features.depts.column.code') },
		{ id: 'leaderName', enableSorting: false, header: t('features.depts.column.leader') },
		{
			id: 'childCount',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.depts.column.childCount')
		},
		{
			id: 'status',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.depts.column.status')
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
		authStore.user ? buildColumnSettingKey(authStore.user.id, '/org/depts') : undefined
	);

	const table = createTable({
		features: appTableFeatures,
		get columns() {
			return columns;
		},
		get data() {
			return selectedNode?.children ?? [];
		},
		getRowId: (row) => row.id,
		// 全量展示：子组织列表随树派生，不渲染分页条
		manualPagination: true
	});
</script>

<div class="flex w-full flex-col pb-8">
	{#if treeState.current.isError}
		<ErrorContent title={t('common.loadError')}>
			{#snippet action()}
				<Button size="sm" onclick={() => void treeState.current.refetch()}>
					{t('common.retry')}
				</Button>
			{/snippet}
		</ErrorContent>
	{:else}
		<div class="grid grid-cols-1 items-start gap-4 lg:grid-cols-[300px_minmax(0,1fr)]">
			<!-- 左栏：组织树面板（与人员通讯录共用 DeptTreePanel） -->
			<DeptTreePanel
				nodes={tree}
				isLoading={treeState.current.isLoading}
				isFetching={treeState.current.isFetching || reorderPending}
				selectedId={selectedNode?.id ?? null}
				onSelect={(node: DeptTreeNode) => (selectedId = node.id)}
				canReorder={permissions.canEdit && !reorderPending}
				onReorder={handleReorder}
				emptyTitle={t('features.depts.tree.empty')}
			>
				{#snippet headerAction()}
					{#if permissions.canAdd}
						<Button
							size="icon-sm"
							variant="outline"
							aria-label={t('features.depts.action.addRoot')}
							onclick={openCreateRoot}
						>
							<Plus />
						</Button>
					{/if}
				{/snippet}
				{#snippet emptyAction()}
					{#if permissions.canAdd}
						<Button size="sm" variant="outline" onclick={openCreateRoot}>
							<Plus data-icon="inline-start" />
							{t('features.depts.action.addRoot')}
						</Button>
					{/if}
				{/snippet}
			</DeptTreePanel>

			<!-- 右栏：选中组织详情 + 子组织列表 -->
			<div class="flex min-w-0 flex-col gap-4">
				<!-- 选中组织详情卡为自定义面板（标题行由选中节点动态渲染），未使用 Card.Header/Title，属记录在案的例外 -->
				<Card.Root class="gap-3 p-4">
					{#if selectedNode}
						<div class="flex flex-wrap items-center justify-between gap-2">
							<div class="flex min-w-0 items-center gap-2">
								<p class="truncate text-sm font-semibold">{selectedNode.name}</p>
								<Badge variant={selectedNode.status === 'enabled' ? 'secondary' : 'destructive'}>
									{t(
										selectedNode.status === 'enabled'
											? 'features.depts.status.enabled'
											: 'features.depts.status.disabled'
									)}
								</Badge>
							</div>
							<div class="flex flex-wrap items-center justify-end gap-2">
								{#if permissions.canAdd}
									<Button size="sm" onclick={() => openCreateChild(selectedNode)}>
										<Plus data-icon="inline-start" />
										{t('features.depts.action.add')}
									</Button>
								{/if}
								{#if permissions.canEdit}
									<Button size="sm" variant="outline" onclick={() => openEdit(selectedNode)}>
										<Pencil data-icon="inline-start" />
										{t('common.edit')}
									</Button>
								{/if}
								{#if permissions.canDelete}
									<Button size="sm" variant="destructive" onclick={() => openDelete(selectedNode)}>
										<Trash2 data-icon="inline-start" />
										{t('common.delete')}
									</Button>
								{/if}
								<DataTableViewOptions {table} storageKey={columnSettingKey} />
							</div>
						</div>
						<div class="flex flex-wrap gap-x-6 gap-y-1 text-sm text-muted-foreground">
							<p>
								{t('features.depts.column.code')}：
								<span class="font-mono">{selectedNode.code ?? '—'}</span>
							</p>
							<p>
								{t('features.depts.column.leader')}：{selectedNode.leaderName ?? '—'}
							</p>
							<p>
								{t('features.depts.detail.childCount', { count: selectedNode.children.length })}
							</p>
						</div>
					{:else}
						<EmptyContent title={t('features.depts.detail.unselected')} class="py-10" />
					{/if}
				</Card.Root>

				<div class="flex min-w-0 flex-col">
					<DataTable
						ariaLabel={t('menu.pageTitle.depts')}
						class="w-full"
						contentClassName="min-w-160"
						isLoading={treeState.current.isLoading}
						{table}
					>
						{#snippet cell({
							cell,
							row
						}: {
							cell: { column: { id: string } };
							row: { original: DeptTreeNode };
						})}
							{@const node = row.original}
							{#if cell.column.id === 'name'}
								<span class="text-sm font-medium">{node.name}</span>
							{:else if cell.column.id === 'code'}
								<span class="font-mono text-sm">{node.code ?? '—'}</span>
							{:else if cell.column.id === 'leaderName'}
								<UserInfo user={deptLeader(node)} />
							{:else if cell.column.id === 'childCount'}
								<Badge variant="secondary">{node.children.length}</Badge>
							{:else if cell.column.id === 'status'}
								<Badge variant={node.status === 'enabled' ? 'secondary' : 'destructive'}>
									{t(
										node.status === 'enabled'
											? 'features.depts.status.enabled'
											: 'features.depts.status.disabled'
									)}
								</Badge>
							{:else if cell.column.id === 'actions'}
								{#if permissions.canAdd || permissions.canEdit || permissions.canDelete}
									<DropdownMenu.Root>
										<DropdownMenu.Trigger
											class="inline-flex size-8 items-center justify-center rounded-md hover:bg-muted"
											aria-label={t('common.actions')}
										>
											<MoreHorizontal class="size-4" />
										</DropdownMenu.Trigger>
										<DropdownMenu.Content align="end">
											<DropdownMenu.Group>
												{#if permissions.canAdd}
													<DropdownMenu.Item onSelect={() => openCreateChild(node)}>
														<Plus class="size-4 text-muted-foreground" />
														{t('features.depts.action.add')}
													</DropdownMenu.Item>
												{/if}
												{#if permissions.canEdit}
													<DropdownMenu.Item onSelect={() => openEdit(node)}>
														<Pencil class="size-4 text-muted-foreground" />
														{t('common.edit')}
													</DropdownMenu.Item>
												{/if}
												{#if permissions.canDelete}
													<DropdownMenu.Item
														variant="destructive"
														onSelect={() => openDelete(node)}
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
					</DataTable>
				</div>
			</div>
		</div>
	{/if}

	<DeptFormDialog
		bind:open={formOpen}
		mode={formMode}
		dept={formDept}
		parentNode={formParentNode}
		{tree}
		onSaved={handleSaved}
	/>

	<ConfirmDialog
		bind:open={deleteOpen}
		destructive
		confirmKeyword={deleteTarget?.name}
		confirmText={t('common.delete')}
		description={t('features.depts.message.deleteDesc', { name: deleteTarget?.name ?? '' })}
		keywordLabel={t('features.depts.message.deleteKeyword')}
		title={t('features.depts.message.deleteTitle')}
		isLoading={deletePending}
		onConfirm={confirmDelete}
	/>
</div>
