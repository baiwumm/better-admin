<script lang="ts">
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Search from '@lucide/svelte/icons/search';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { useMenuPermissions } from '#lib/hooks/use-permissions.svelte.js';
	import { t } from '#lib/i18n/index.js';

	/**
	 * DataTable 工具栏「搜索 / 重置」按钮对（全局共用）：
	 * 依赖当前菜单的 SEARCH / RESET 权限位门控显隐（对齐 React 端 DataTableSearchReset）。
	 */
	let {
		canReset,
		isFetching = false,
		onSearch,
		onReset
	}: {
		canReset: boolean;
		isFetching?: boolean;
		onSearch: () => void;
		onReset: () => void;
	} = $props();

	const permissions = useMenuPermissions();
	const canSearch = $derived(permissions.canSearch);
	const canResetByPermission = $derived(permissions.canReset);
</script>

{#if canSearch || canResetByPermission}
	{#if canSearch}
		<Button size="sm" disabled={isFetching} onclick={onSearch}>
			{#if isFetching}
				<Spinner data-icon="inline-start" />
			{:else}
				<Search data-icon="inline-start" />
			{/if}
			{t('common.datatable.search')}
		</Button>
	{/if}
	{#if canResetByPermission}
		<Button size="sm" variant="outline" disabled={!canReset || isFetching} onclick={onReset}>
			<RotateCcw data-icon="inline-start" />
			{t('common.datatable.reset')}
		</Button>
	{/if}
{/if}
