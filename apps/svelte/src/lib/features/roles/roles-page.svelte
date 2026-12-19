<script lang="ts">
	import { createTable } from '@tanstack/svelte-table';
	import type { PaginationState, Updater } from '@tanstack/svelte-table';
	import { toast } from 'svelte-sonner';
	import MoreHorizontal from '@lucide/svelte/icons/more-horizontal';
	import Pencil from '@lucide/svelte/icons/pencil';
	import Plus from '@lucide/svelte/icons/plus';
	import Power from '@lucide/svelte/icons/power';
	import KeyRound from '@lucide/svelte/icons/key-round';
	import ShieldCheck from '@lucide/svelte/icons/shield-check';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import type { Role } from '#lib/api-types.js';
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
	import * as Avatar from '#lib/components/ui/avatar/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { ROLES_QUERY_KEY, deleteRole, getRoleErrorMessage, updateRole } from './role-api.js';
	import RoleFormDialog from './role-form-dialog.svelte';
	import RoleGrantDrawer from './role-grant-drawer.svelte';
	import RoleMembersDrawer from './role-members-drawer.svelte';
	import { rolesListStore } from './roles-list-store.svelte.js';
	import { useMenuPermissions } from '#lib/hooks/use-permissions.svelte.js';
	import { useListQuery } from '#lib/list/use-list-query.svelte.js';
	import { MENUS_QUERY_KEY } from '#lib/menu-fetch.js';
	import { SUPER_ADMIN_ROLE_CODE } from '#lib/constants.js';
	import { t } from '#lib/i18n/index.js';
	import { formatDateTime } from '#lib/format-date.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';
	import { queryClient } from '#lib/query-client.js';
	import { cn } from '#lib/utils.js';

	/**
	 * 角色管理页（对齐 React 端 RolesPage）：服务端分页列表（page/pageSize/search/enabled）
	 * + CRUD + 菜单授权 + 关联用户名单穿透。
	 */
	type RoleFormMode = 'create' | 'edit';

	const permissions = useMenuPermissions();
	const list = useListQuery<Role, { enabled: string | null }>({
		store: rolesListStore,
		queryKeyPrefix: ROLES_QUERY_KEY,
		path: '/roles',
		buildFilters: (f) => (f.enabled ? { enabled: f.enabled } : {})
	});

	const filters = $derived(rolesListStore.filters);
	const page = $derived(rolesListStore.page);
	const pageSize = $derived(rolesListStore.pageSize);
	const search = $derived(rolesListStore.search);

	// 模块级 store 会跨页面保留搜索词，输入框初值必须回填
	let searchInput = $state(rolesListStore.search);
	const searchDirty = $derived(searchInput.trim() !== search);

	const filterOptions = $derived([
		{ value: 'true', label: t('features.roles.filter.enabled') },
		{ value: 'false', label: t('features.roles.filter.disabled') }
	]);

	let formOpen = $state(false);
	let formMode = $state<RoleFormMode>('create');
	let formRole = $state<Role | null>(null);
	let grantOpen = $state(false);
	let grantRole = $state<Role | null>(null);
	let deleteOpen = $state(false);
	let deleteTarget = $state<Role | null>(null);
	let membersOpen = $state(false);
	let membersRole = $state<Role | null>(null);

	const columns = $derived<AppColumnDef<Role>[]>([
		{ id: 'name', enableSorting: false, header: t('features.roles.column.name') },
		{ id: 'code', enableSorting: false, header: t('features.roles.column.code') },
		{ id: 'description', enableSorting: false, header: t('features.roles.column.description') },
		{ id: 'readers', enableSorting: false, header: t('features.roles.column.readers') },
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
			header: t('features.roles.column.enabled')
		},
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
		authStore.user ? buildColumnSettingKey(authStore.user.id, '/settings/roles') : undefined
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
				rolesListStore.setPageSize(next.pageSize);
			} else {
				rolesListStore.setPage(next.pageIndex + 1);
			}
		}
	});

	function applySearch() {
		list.submitSearch(searchInput.trim());
	}

	function resetFilters() {
		searchInput = '';
		rolesListStore.reset();
	}

	function invalidateList() {
		void queryClient.invalidateQueries({ queryKey: ROLES_QUERY_KEY });
	}

	function openForm(mode: RoleFormMode, role: Role | null) {
		formMode = mode;
		formRole = role;
		formOpen = true;
	}

	function openMembers(role: Role) {
		membersRole = role;
		membersOpen = true;
	}

	function toggleStatus(role: Role) {
		const enabling = !role.enabled;

		toast.promise(
			updateRole(role.id, { name: role.name, enabled: enabling }).then(() => {
				invalidateList();
			}),
			{
				loading: t(
					enabling ? 'features.roles.message.enabling' : 'features.roles.message.disabling'
				),
				success: t('features.roles.message.statusSuccess'),
				error: (error: unknown) => getRoleErrorMessage(error)
			}
		);
	}

	async function confirmDelete() {
		if (!deleteTarget) return;
		try {
			await deleteRole(deleteTarget.id);
		} catch (error) {
			toast.error(getRoleErrorMessage(error));

			return;
		}
		invalidateList();
		toast.success(t('features.roles.message.deleteSuccess'));
	}

	function handleGrantSaved() {
		void queryClient.invalidateQueries({ queryKey: MENUS_QUERY_KEY, exact: true });
	}
</script>

<div class="flex w-full flex-col pb-8">
	<DataTableToolbar {table} {columnSettingKey}>
		<DataTableSearch
			class="w-64"
			placeholder={t('features.roles.searchPlaceholder')}
			ariaLabel={t('features.roles.searchPlaceholder')}
			bind:value={searchInput}
			onsubmit={applySearch}
		/>
		<DataTableFilterSelect
			ariaLabel={t('features.roles.column.enabled')}
			options={filterOptions}
			placeholder={t('features.roles.column.enabled')}
			value={filters.enabled}
			onChange={(value: string | null) => rolesListStore.setFilters({ enabled: value })}
		/>
		<DataTableSearchReset
			canReset={searchDirty || search !== '' || filters.enabled !== null}
			isFetching={list.isFetching}
			onReset={resetFilters}
			onSearch={applySearch}
		/>
		{#if permissions.canAdd}
			<Button size="sm" variant="outline" onclick={() => openForm('create', null)}>
				<Plus data-icon="inline-start" />
				{t('features.roles.action.add')}
			</Button>
		{/if}
	</DataTableToolbar>

	<DataTable
		ariaLabel={t('menu.pageTitle.roles')}
		class="w-full"
		contentClassName="min-w-190"
		isError={list.isError}
		isLoading={list.isLoading || list.isFetching}
		{table}
		total={list.pagination.total}
		{page}
		{pageSize}
		onPageChange={(next: number) => rolesListStore.setPage(next)}
		onPageSizeChange={(next: number) => rolesListStore.setPageSize(next)}
		onRetry={() => void list.refetch()}
		cell={rowCell}
	/>

	<RoleFormDialog bind:open={formOpen} mode={formMode} role={formRole} onSaved={invalidateList} />

	<RoleGrantDrawer
		bind:open={grantOpen}
		role={grantOpen && grantRole
			? { id: grantRole.id, name: grantRole.name, code: grantRole.code }
			: null}
		onSaved={handleGrantSaved}
	/>

	<RoleMembersDrawer bind:open={membersOpen} role={membersRole} />

	<ConfirmDialog
		bind:open={deleteOpen}
		destructive
		confirmKeyword={deleteTarget?.code}
		confirmText={t('common.delete')}
		description={t('features.roles.message.deleteDesc', {
			name: deleteTarget?.name ?? ''
		})}
		keywordLabel={t('features.roles.message.deleteKeyword')}
		title={t('features.roles.message.deleteTitle')}
		onConfirm={confirmDelete}
	/>
</div>

{#snippet rowCell({ cell, row }: { cell: { column: { id: string } }; row: { original: Role } })}
	{@const role = row.original}
	{#if cell.column.id === 'name'}
		<div class="flex items-center gap-2">
			<ShieldCheck aria-hidden class="size-4 shrink-0 text-muted-foreground" />
			<span class="text-sm font-medium">{role.name}</span>
		</div>
	{:else if cell.column.id === 'code'}
		<span class="font-mono text-sm">{role.code}</span>
	{:else if cell.column.id === 'description'}
		<span class="block max-w-64 truncate text-sm text-muted-foreground">
			{role.description || '—'}
		</span>
	{:else if cell.column.id === 'readers'}
		{@const readers = role.readers ?? []}
		{#if readers.length === 0}
			<span class="text-sm text-muted-foreground">—</span>
		{:else}
			{@const shown = readers.slice(0, 3)}
			{@const extra = Math.max((role.userCount ?? shown.length) - shown.length, 0)}
			<Avatar.Group>
				{#each shown as reader (reader.id)}
					{#key reader.avatar ?? 'fallback'}
						<Avatar.Root size="sm">
							{#if reader.avatar}
								<Avatar.Image alt={reader.name} src={reader.avatar} />
							{/if}
							<Avatar.Fallback>{reader.name.slice(0, 1)}</Avatar.Fallback>
						</Avatar.Root>
					{/key}
				{/each}
				{#if extra > 0}
					<Avatar.GroupCount
						role="button"
						tabindex={0}
						class="cursor-pointer transition-opacity hover:opacity-80"
						aria-label={t('features.roles.members.title', { name: role.name })}
						onclick={() => openMembers(role)}
						onkeydown={(event: KeyboardEvent) => {
							if (event.key === 'Enter' || event.key === ' ') {
								event.preventDefault();
								openMembers(role);
							}
						}}
					>
						+{extra}
					</Avatar.GroupCount>
				{/if}
			</Avatar.Group>
		{/if}
	{:else if cell.column.id === 'sort'}
		<Badge variant="secondary">{role.sort}</Badge>
	{:else if cell.column.id === 'enabled'}
		<Badge variant={role.enabled ? 'secondary' : 'destructive'}>
			{t(role.enabled ? 'features.roles.filter.enabled' : 'features.roles.filter.disabled')}
		</Badge>
	{:else if cell.column.id === 'createdAt'}
		<span class="text-sm text-muted-foreground">
			{formatDateTime(role.createdAt, languageStore.language)}
		</span>
	{:else if cell.column.id === 'actions'}
		{@const isSuperAdmin = role.code === SUPER_ADMIN_ROLE_CODE}
		{@const canGrantRow = permissions.canGrant && !isSuperAdmin}
		{@const canToggle = permissions.canEdit && !isSuperAdmin}
		{@const canDeleteRow = permissions.canDelete && !isSuperAdmin}
		{#if canGrantRow || permissions.canEdit || canDeleteRow}
			<DropdownMenu.Root>
				<DropdownMenu.Trigger
					class="inline-flex size-8 items-center justify-center rounded-md hover:bg-muted"
					aria-label={t('common.actions')}
				>
					<MoreHorizontal class="size-4" />
				</DropdownMenu.Trigger>
				<DropdownMenu.Content align="end">
					<DropdownMenu.Group>
						{#if canGrantRow}
							<DropdownMenu.Item
								onSelect={() => {
									grantRole = role;
									grantOpen = true;
								}}
							>
								<KeyRound class="size-4 text-muted-foreground" />
								{t('features.roles.action.grant')}
							</DropdownMenu.Item>
						{/if}
						{#if permissions.canEdit}
							<DropdownMenu.Item onSelect={() => openForm('edit', role)}>
								<Pencil class="size-4 text-muted-foreground" />
								{t('common.edit')}
							</DropdownMenu.Item>
						{/if}
						{#if canToggle}
							<DropdownMenu.Item onSelect={() => toggleStatus(role)}>
								<Power
									class={cn('size-4', role.enabled ? 'text-destructive' : 'text-muted-foreground')}
								/>
								{t(role.enabled ? 'features.roles.action.disable' : 'features.roles.action.enable')}
							</DropdownMenu.Item>
						{/if}
						{#if canDeleteRow}
							<DropdownMenu.Item
								variant="destructive"
								onSelect={() => {
									deleteTarget = role;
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
