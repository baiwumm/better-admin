<script lang="ts">
	import { createTable } from '@tanstack/svelte-table';
	import type { PaginationState, Updater } from '@tanstack/svelte-table';
	import { toast } from 'svelte-sonner';
	import House from '@lucide/svelte/icons/house';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import MoreHorizontal from '@lucide/svelte/icons/more-horizontal';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import Power from '@lucide/svelte/icons/power';
	import PowerOff from '@lucide/svelte/icons/power-off';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import type { User, UserStatus } from '#lib/api-types.js';
	import BrandIcon from '#lib/components/brand-icon.svelte';
	import ConfirmDialog from '#lib/components/common/confirm-dialog.svelte';
	import DataTable from '#lib/components/common/data-table/data-table.svelte';
	import DataTableBulkActions from '#lib/components/common/data-table/data-table-bulk-actions.svelte';
	import DataTableFilterSelect from '#lib/components/common/data-table/data-table-filter-select.svelte';
	import DataTableSearch from '#lib/components/common/data-table/data-table-search.svelte';
	import DataTableSearchReset from '#lib/components/common/data-table/data-table-search-reset.svelte';
	import DataTableToolbar from '#lib/components/common/data-table/data-table-toolbar.svelte';
	import { buildColumnSettingKey } from '#lib/components/common/data-table/column-setting.js';
	import type { AppColumnDef } from '#lib/components/common/data-table/table-types.js';
	import { appTableFeatures } from '#lib/components/common/data-table/table-types.js';
	import UserInfo from '#lib/components/user-info.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import {
		USERS_QUERY_KEY,
		batchDeleteUsers,
		deleteUser,
		getUserErrorMessage,
		updateUserStatus
	} from './user-api.js';
	import UserFormDialog from './user-form-dialog.svelte';
	import UserResetPasswordDialog from './user-reset-password-dialog.svelte';
	import { usersListStore } from './users-list-store.svelte.js';
	import { useMenuPermissions } from '#lib/hooks/use-permissions.svelte.js';
	import { useListQuery } from '#lib/list/use-list-query.svelte.js';
	import { authStore } from '#lib/stores/auth-store.svelte.js';
	import { isProtectedUser } from '#lib/user-protection.js';
	import { buildProfileLinks } from '#lib/profile-links.js';
	import { t } from '#lib/i18n/index.js';
	import { formatDateTime } from '#lib/format-date.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';
	import { queryClient } from '#lib/query-client.js';

	type UserFormMode = 'create' | 'edit';

	/**
	 * 用户管理页（对齐 React 端 UsersPage）：服务端分页列表 + CRUD + 状态切换
	 * + 重置密码 + 批量操作；写操作保护在前后端双层生效。
	 */
	const permissions = useMenuPermissions();
	const currentUser = $derived(authStore.user);

	const list = useListQuery<User, { status: string | null }>({
		store: usersListStore,
		queryKeyPrefix: USERS_QUERY_KEY,
		path: '/users',
		buildFilters: (f) => (f.status ? { status: f.status } : {})
	});

	const filters = $derived(usersListStore.filters);
	const page = $derived(usersListStore.page);
	const pageSize = $derived(usersListStore.pageSize);
	const search = $derived(usersListStore.search);

	// 模块级 store 会跨页面保留搜索词，输入框初值必须回填，否则会出现「框空但列表已过滤」
	let searchInput = $state(usersListStore.search);
	const searchDirty = $derived(searchInput.trim() !== search);

	const filterOptions = $derived([
		{ value: 'active', label: t('features.users.filter.active') },
		{ value: 'disabled', label: t('features.users.filter.disabled') }
	]);

	let formOpen = $state(false);
	let formMode = $state<UserFormMode>('create');
	let formUser = $state<User | null>(null);
	let resetOpen = $state(false);
	let resetTarget = $state<User | null>(null);
	let deleteOpen = $state(false);
	let deleteTarget = $state<User | null>(null);
	let batchDeleteOpen = $state(false);
	let batchDeleteIds = $state<string[]>([]);
	let statusOpen = $state(false);
	let statusTarget = $state<{ users: User[]; next: UserStatus } | null>(null);

	const columns = $derived<AppColumnDef<User>[]>([
		{ id: 'select', enableSorting: false, enableHiding: false, header: '' },
		{ id: 'user', enableSorting: false, header: t('features.users.column.user') },
		{
			id: 'username',
			accessorFn: (row: User) => row.username,
			enableSorting: true,
			header: t('features.users.column.username')
		},
		{
			id: 'status',
			accessorFn: (row: User) => row.status,
			enableSorting: true,
			meta: { align: 'center' },
			header: t('features.users.column.status')
		},
		{
			id: 'gender',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.users.column.gender')
		},
		{ id: 'deptName', enableSorting: false, header: t('features.users.column.dept') },
		{
			id: 'roles',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.users.column.roles')
		},
		{
			id: 'links',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.users.column.links')
		},
		{
			id: 'lastLoginAt',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.users.column.lastLoginAt')
		},
		{
			id: 'createdAt',
			accessorFn: (row: User) => row.createdAt,
			enableSorting: true,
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
		authStore.user ? buildColumnSettingKey(authStore.user.id, '/settings/users') : undefined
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
		enableRowSelection: (row) => !isProtectedUser(row.original, currentUser),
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
				return usersListStore.sorting;
			}
		},
		onPaginationChange: (updater: Updater<PaginationState>) => {
			const current: PaginationState = { pageIndex: page - 1, pageSize };
			const next: PaginationState = typeof updater === 'function' ? updater(current) : updater;

			if (next.pageSize !== pageSize) {
				usersListStore.setPageSize(next.pageSize);
			} else {
				usersListStore.setPage(next.pageIndex + 1);
			}
		},
		onSortingChange: (updater) => {
			const current = usersListStore.sorting;

			usersListStore.setSorting(typeof updater === 'function' ? updater(current) : updater);
		}
	});

	const selectedRows = $derived.by(() => {
		table.atoms.rowSelection.get();

		return table.getSelectedRowModel().rows;
	});
	const selectedUsers = $derived(selectedRows.map((row) => row.original));

	function applySearch() {
		list.submitSearch(searchInput.trim());
	}

	function resetFilters() {
		searchInput = '';
		usersListStore.reset();
	}

	function invalidateList() {
		void queryClient.invalidateQueries({ queryKey: USERS_QUERY_KEY });
	}

	function openForm(mode: UserFormMode, user: User | null) {
		formMode = mode;
		formUser = user;
		formOpen = true;
	}

	async function confirmStatusChange() {
		if (!statusTarget) return;
		const { users, next } = statusTarget;
		const results = await Promise.allSettled(users.map((user) => updateUserStatus(user.id, next)));

		invalidateList();
		table.resetRowSelection();

		const failed = results.filter((result) => result.status === 'rejected');

		if (failed.length === 0) {
			toast.success(
				users.length === 1
					? t('features.users.message.statusChangeSuccess')
					: t('features.users.message.batchStatusSuccess', { count: users.length })
			);

			return;
		}
		toast.warning(
			t('features.users.message.batchStatusPartial', {
				ok: users.length - failed.length,
				fail: failed.length
			})
		);
		const firstError = failed[0];

		if (firstError.status === 'rejected') {
			toast.error(getUserErrorMessage(firstError.reason));
		}
	}

	async function confirmDelete() {
		if (!deleteTarget) return;
		try {
			await deleteUser(deleteTarget.id);
		} catch (error) {
			toast.error(getUserErrorMessage(error));
			throw error;
		}
		invalidateList();
		table.resetRowSelection();
		toast.success(t('features.users.message.deleteSuccess'));
	}

	async function confirmBatchDelete() {
		try {
			await batchDeleteUsers(batchDeleteIds);
		} catch (error) {
			toast.error(getUserErrorMessage(error));
			throw error;
		}
		invalidateList();
		table.resetRowSelection();
		toast.success(t('features.users.message.deleteSuccess'));
	}
</script>

<div class="flex w-full flex-col pb-8">
	<DataTableToolbar {table} {columnSettingKey}>
		<DataTableSearch
			class="w-64"
			placeholder={t('features.users.searchPlaceholder')}
			ariaLabel={t('features.users.searchPlaceholder')}
			bind:value={searchInput}
			onsubmit={applySearch}
		/>
		<DataTableFilterSelect
			ariaLabel={t('features.users.column.status')}
			options={filterOptions}
			placeholder={t('features.users.column.status')}
			value={filters.status}
			onChange={(value: string | null) => usersListStore.setFilters({ status: value })}
		/>
		<DataTableSearchReset
			canReset={searchDirty || search !== '' || filters.status !== null}
			isFetching={list.isFetching}
			onReset={resetFilters}
			onSearch={applySearch}
		/>
		{#if permissions.canAdd}
			<Button size="sm" variant="outline" onclick={() => openForm('create', null)}>
				<Plus data-icon="inline-start" />
				{t('features.users.action.add')}
			</Button>
		{/if}
	</DataTableToolbar>

	<DataTable
		ariaLabel={t('menu.pageTitle.users')}
		class="w-full"
		contentClassName="min-w-215"
		isError={list.isError}
		isLoading={list.isLoading || list.isFetching}
		{table}
		total={list.pagination.total}
		{page}
		{pageSize}
		onPageChange={(next: number) => usersListStore.setPage(next)}
		onPageSizeChange={(next: number) => usersListStore.setPageSize(next)}
		onRetry={() => void list.refetch()}
		cell={rowCell}
	/>

	<DataTableBulkActions
		selectedCount={selectedRows.length}
		onClear={() => table.resetRowSelection()}
	>
		{#if permissions.canEdit}
			<Button
				size="sm"
				variant="ghost"
				onclick={() => {
					statusTarget = { users: selectedUsers, next: 'active' };
					statusOpen = true;
				}}
			>
				<Power data-icon="inline-start" />
				{t('features.users.bulk.enable')}
			</Button>
			<Button
				size="sm"
				variant="ghost"
				onclick={() => {
					statusTarget = { users: selectedUsers, next: 'disabled' };
					statusOpen = true;
				}}
			>
				<PowerOff data-icon="inline-start" />
				{t('features.users.bulk.disable')}
			</Button>
		{/if}
		{#if permissions.canBatchDelete}
			<Button
				size="sm"
				variant="destructive"
				onclick={() => {
					batchDeleteIds = selectedUsers.map((user) => user.id);
					batchDeleteOpen = true;
				}}
			>
				<Trash2 data-icon="inline-start" />
				{t('features.users.bulk.delete')}
			</Button>
		{/if}
	</DataTableBulkActions>

	<UserFormDialog bind:open={formOpen} mode={formMode} user={formUser} onSaved={invalidateList} />

	<UserResetPasswordDialog
		bind:open={resetOpen}
		user={resetOpen ? resetTarget : null}
		onSaved={invalidateList}
	/>

	<ConfirmDialog
		bind:open={deleteOpen}
		destructive
		confirmKeyword={deleteTarget?.username}
		confirmText={t('common.delete')}
		description={t('features.users.message.deleteDesc', {
			name: deleteTarget?.username ?? ''
		})}
		keywordLabel={t('features.users.message.deleteKeyword')}
		title={t('features.users.message.deleteTitle')}
		onConfirm={confirmDelete}
	/>

	<ConfirmDialog
		bind:open={batchDeleteOpen}
		destructive
		confirmKeyword="DELETE"
		confirmText={t('common.delete')}
		description={t('features.users.message.batchDeleteDesc', { count: batchDeleteIds.length })}
		keywordLabel={t('features.users.message.batchDeleteKeyword')}
		title={t('features.users.message.batchDeleteTitle')}
		onConfirm={confirmBatchDelete}
	/>

	<ConfirmDialog
		bind:open={statusOpen}
		destructive={statusTarget?.next === 'disabled'}
		confirmText={statusTarget?.next === 'disabled'
			? t('features.users.action.disable')
			: t('features.users.action.enable')}
		description={statusTarget
			? statusTarget.users.length === 1
				? statusTarget.next === 'disabled'
					? t('features.users.message.disableDesc', {
							name: statusTarget.users[0]?.username ?? ''
						})
					: t('features.users.message.enableDesc', {
							name: statusTarget.users[0]?.username ?? ''
						})
				: statusTarget.next === 'disabled'
					? t('features.users.message.batchDisableDesc', { count: statusTarget.users.length })
					: t('features.users.message.batchEnableDesc', { count: statusTarget.users.length })
			: null}
		title={t(
			statusTarget?.next === 'disabled'
				? 'features.users.message.disableTitle'
				: 'features.users.message.enableTitle'
		)}
		onConfirm={confirmStatusChange}
	/>
</div>

{#snippet rowCell({ cell, row }: { cell: { column: { id: string } }; row: { original: User } })}
	{@const user = row.original}
	{#if cell.column.id === 'user'}
		<UserInfo class="min-w-0" {user} />
	{:else if cell.column.id === 'username'}
		<span class="text-sm font-medium">{user.username}</span>
	{:else if cell.column.id === 'status'}
		<Badge variant={user.status === 'active' ? 'secondary' : 'destructive'}>
			{t(
				user.status === 'active' ? 'features.users.filter.active' : 'features.users.filter.disabled'
			)}
		</Badge>
	{:else if cell.column.id === 'gender'}
		<span class="text-sm">
			{user.gender
				? t(user.gender === 'male' ? 'features.users.gender.male' : 'features.users.gender.female')
				: '—'}
		</span>
	{:else if cell.column.id === 'deptName'}
		<span class="text-sm">{user.deptName ?? '—'}</span>
	{:else if cell.column.id === 'roles'}
		{@const roles = user.roles}
		{#if roles.length === 0}
			<span class="text-sm text-muted-foreground">—</span>
		{:else}
			{@const visibleRoles = roles.slice(0, 2)}
			{@const extraCount = roles.length - visibleRoles.length}
			<div class="flex flex-wrap items-center justify-center gap-1">
				{#each visibleRoles as role (role.id)}
					<Badge variant="secondary">{role.name}</Badge>
				{/each}
				{#if extraCount > 0}
					<Badge
						variant="secondary"
						title={roles.map((role) => role.name).join('、')}
						aria-label={t('features.users.rolesMore')}
					>
						+{extraCount}
					</Badge>
				{/if}
			</div>
		{/if}
	{:else if cell.column.id === 'links'}
		{@const links = buildProfileLinks(user)}
		{#if links.length === 0}
			<span class="text-sm text-muted-foreground">—</span>
		{:else}
			{@const name = user.displayName || user.username}
			<div class="flex items-center justify-center gap-1">
				{#each links as link (link.key)}
					<a
						href={link.url}
						target="_blank"
						rel="noreferrer"
						class="inline-flex size-8 items-center justify-center rounded-md hover:bg-muted"
						aria-label={`${name} ${t(link.labelKey)}`}
						title={t(link.labelKey)}
					>
						{#if link.key === 'website'}
							<House class="size-4" />
						{:else}
							<BrandIcon name={link.key} class="size-4" />
						{/if}
					</a>
				{/each}
			</div>
		{/if}
	{:else if cell.column.id === 'lastLoginAt'}
		<span class="text-sm text-muted-foreground">
			{user.lastLoginAt ? formatDateTime(user.lastLoginAt, languageStore.language) : '—'}
		</span>
	{:else if cell.column.id === 'createdAt'}
		<span class="text-sm text-muted-foreground">
			{formatDateTime(user.createdAt, languageStore.language)}
		</span>
	{:else if cell.column.id === 'actions'}
		{@const isProtected = isProtectedUser(user, currentUser)}
		{@const canToggle = permissions.canEdit && !(isProtected && user.status === 'active')}
		{@const nextStatus: UserStatus = user.status === 'active' ? 'disabled' : 'active'}
		{#if permissions.canEdit || permissions.canDelete || permissions.canResetPassword}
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
							<DropdownMenu.Item onSelect={() => openForm('edit', user)}>
								<Pencil class="size-4 text-muted-foreground" />
								{t('common.edit')}
							</DropdownMenu.Item>
						{/if}
						{#if permissions.canResetPassword && !isProtected}
							<DropdownMenu.Item
								onSelect={() => {
									resetTarget = user;
									resetOpen = true;
								}}
							>
								<KeyRound class="size-4 text-muted-foreground" />
								{t('features.users.action.resetPassword')}
							</DropdownMenu.Item>
						{/if}
						{#if canToggle}
							<DropdownMenu.Item
								onSelect={() => {
									statusTarget = { users: [user], next: nextStatus };
									statusOpen = true;
								}}
							>
								<Power
									class={user.status === 'active'
										? 'size-4 text-destructive'
										: 'size-4 text-muted-foreground'}
								/>
								{t(
									user.status === 'active'
										? 'features.users.action.disable'
										: 'features.users.action.enable'
								)}
							</DropdownMenu.Item>
						{/if}
						{#if permissions.canDelete && !isProtected}
							<DropdownMenu.Item
								variant="destructive"
								onSelect={() => {
									deleteTarget = user;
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
	{/if}
{/snippet}
