<script lang="ts">
	import { createTable } from '@tanstack/svelte-table';
	import type { PermissionItem } from '#lib/api-types.js';
	import DataTable from '#lib/components/common/data-table/data-table.svelte';
	import DataTableSearch from '#lib/components/common/data-table/data-table-search.svelte';
	import DataTableSearchReset from '#lib/components/common/data-table/data-table-search-reset.svelte';
	import DataTableToolbar from '#lib/components/common/data-table/data-table-toolbar.svelte';
	import { authStore } from '#lib/stores/auth-store.svelte.js';
	import { buildColumnSettingKey } from '#lib/components/common/data-table/column-setting.js';
	import type { AppColumnDef } from '#lib/components/common/data-table/table-types.js';
	import { appTableFeatures } from '#lib/components/common/data-table/table-types.js';
	import { usePermissions } from '#lib/hooks/use-permissions.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import MenuIcon from '#lib/components/menu-icon.svelte';

	/**
	 * 权限管理页（只读展示，对齐 React 端 PermissionsPage）：
	 * 数据来自 GET /permissions（value/label/bits/icon）；权限名称按 value 做 i18n 映射，
	 * 显示格式「名称(权限点)」；数据量小，全量展示、前端过滤。
	 */
	type PermissionRow = PermissionItem & { order: number };

	function getPermissionBaseName(item: PermissionItem, translate: (key: string) => string): string {
		const key = `features.permissions.items.${item.value}`;
		const translated = translate(key);

		return translated === key ? item.label : translated;
	}

	const permissionsQuery = usePermissions();
	let searchInput = $state('');
	let search = $state('');

	const items = $derived<PermissionRow[]>(
		(permissionsQuery.data ?? [])
			.map((item, index) => ({ ...item, order: index }))
			.sort((a, b) => {
				const aBits = BigInt(a.bits);
				const bBits = BigInt(b.bits);

				if (aBits !== bBits) return aBits < bBits ? -1 : 1;

				return a.order - b.order;
			})
	);

	const filtered = $derived.by<PermissionRow[]>(() => {
		const normalized = search.trim().toLowerCase();

		if (!normalized) return items;

		return items.filter((item) =>
			[getPermissionBaseName(item, t), item.value, item.label].some((text) =>
				text.toLowerCase().includes(normalized)
			)
		);
	});

	const columns = $derived<AppColumnDef<PermissionRow>[]>([
		{ id: 'label', enableSorting: false, header: t('features.permissions.column.name') },
		{
			id: 'icon',
			enableSorting: false,
			meta: { align: 'center' },
			header: t('features.permissions.column.icon')
		},
		{ id: 'bits', enableSorting: false, header: t('features.permissions.column.bits') }
	]);

	const columnSettingKey = $derived(
		authStore.user ? buildColumnSettingKey(authStore.user.id, '/settings/permissions') : undefined
	);

	const table = createTable({
		features: appTableFeatures,
		get columns() {
			return columns;
		},
		get data() {
			return filtered;
		},
		manualPagination: true,
		manualSorting: true
	});

	function applySearch() {
		search = searchInput.trim();
	}

	function resetSearch() {
		searchInput = '';
		search = '';
	}
</script>

<div class="flex w-full flex-col pb-8">
	<DataTableToolbar {table} {columnSettingKey}>
		<DataTableSearch
			class="w-64"
			placeholder={t('features.permissions.searchPlaceholder')}
			ariaLabel={t('common.datatable.searchLabel')}
			bind:value={searchInput}
			onsubmit={applySearch}
		/>
		<DataTableSearchReset canReset onReset={resetSearch} onSearch={applySearch} />
	</DataTableToolbar>

	<DataTable
		ariaLabel={t('menu.pageTitle.permissions')}
		class="w-full"
		contentClassName="min-w-140"
		isError={permissionsQuery.isError}
		isLoading={permissionsQuery.isLoading}
		{table}
		onRetry={() => void permissionsQuery.refetch()}
		cell={rowCell}
	/>
</div>

{#snippet rowCell({
	cell,
	row
}: {
	cell: { column: { id: string } };
	row: { original: PermissionRow };
})}
	{@const item = row.original}
	{#if cell.column.id === 'label'}
		<span class="font-medium">
			{getPermissionBaseName(item, t)}
			<span class="ms-1 text-muted-foreground">({item.value})</span>
		</span>
	{:else if cell.column.id === 'icon'}
		{#if item.icon}
			<MenuIcon name={item.icon} class="size-4 text-muted-foreground" />
		{:else}
			<span class="text-muted-foreground">—</span>
		{/if}
	{:else if cell.column.id === 'bits'}
		<span class="text-muted-foreground">{item.bits}</span>
	{/if}
{/snippet}
