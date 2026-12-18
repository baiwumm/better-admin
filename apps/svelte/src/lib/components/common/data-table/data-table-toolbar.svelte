<script lang="ts" generics="TData extends RowData">
	import type { Snippet } from 'svelte';
	import type { RowData } from '@tanstack/svelte-table';
	import DataTableViewOptions from './data-table-view-options.svelte';
	import type { AppTable } from './table-types.js';
	import { cn } from '#lib/utils.js';

	/**
	 * 表格工具栏（纯布局壳）：左侧 children + 右侧列设置（table + columnSettingKey）
	 * 与 end 追加插槽；列设置按 column-setting:{userId}:{routePath} 持久化。
	 */
	let {
		children,
		end,
		table,
		columnSettingKey,
		class: className
	}: {
		children?: Snippet;
		end?: Snippet;
		table?: AppTable<TData>;
		columnSettingKey?: string;
		class?: string;
	} = $props();
</script>

<div
	class={cn(
		'mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4',
		className
	)}
>
	<div class="flex flex-1 flex-wrap items-center gap-2">
		{@render children?.()}
	</div>
	<div class="flex items-center gap-2">
		{@render end?.()}
		{#if table}
			<DataTableViewOptions {table} storageKey={columnSettingKey} />
		{/if}
	</div>
</div>
