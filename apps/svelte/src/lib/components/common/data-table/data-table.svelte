<script lang="ts" generics="TData extends RowData">
	import type { Snippet } from 'svelte';
	import type { RowData } from '@tanstack/svelte-table';
	import ArrowDown from '@lucide/svelte/icons/arrow-down';
	import ArrowUp from '@lucide/svelte/icons/arrow-up';
	import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import * as Table from '#lib/components/ui/table/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import EmptyContent from '#lib/components/common/empty-content.svelte';
	import ErrorContent from '#lib/components/common/error-content.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import DataTablePagination from './data-table-pagination.svelte';
	import DataTableSelectAll from './data-table-select-all.svelte';
	import DataTableSelectRow from './data-table-select-row.svelte';
	import type { AppCell, AppRow, AppTable } from './table-types.js';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';

	/** 首屏加载骨架行数 */
	const SKELETON_ROWS = 6;

	/**
	 * TanStack Table（逻辑层）→ shadcn-svelte Table（渲染层）桥接，
	 * 对齐 React 端 components/common/data-table/data-table.tsx：
	 * - 排序：列头可排序时渲染按钮（sorting 状态由页面受控接入列表 store）；
	 * - 行选择：select 列由 DataTableSelectAll / DataTableSelectRow 自动桥接；
	 * - 服务端分页：传 total 时在表尾渲染分页条（page/pageSize 由页面传入）；
	 * - 错误态：强制清空行并渲染错误占位（重试走 onRetry）。
	 */
	let {
		table,
		isLoading = false,
		total,
		isError = false,
		onRetry,
		ariaLabel,
		class: className,
		contentClassName,
		page,
		pageSize,
		onPageChange,
		onPageSizeChange,
		emptyState,
		cell: cellSnippet
	}: {
		table: AppTable<TData>;
		isLoading?: boolean;
		total?: number;
		isError?: boolean;
		onRetry?: () => void;
		ariaLabel?: string;
		class?: string;
		contentClassName?: string;
		page?: number;
		pageSize?: number;
		onPageChange?: (page: number) => void;
		onPageSizeChange?: (pageSize: number) => void;
		emptyState?: Snippet;
		cell?: Snippet<[{ cell: AppCell<TData>; row: AppRow<TData> }]>;
	} = $props();

	const rows = $derived(isError ? [] : table.getRowModel().rows);
	const columnCount = $derived(table.getVisibleLeafColumns().length);
	const showSkeleton = $derived(isLoading && rows.length === 0 && !isError);
	const showPagination = $derived(total !== undefined && !isError);
</script>

<div class={cn('relative', className)}>
	<Table.Root aria-label={ariaLabel} class={contentClassName}>
		<Table.Header>
			{#each table.getHeaderGroups() as group (group.id)}
				<Table.Row>
					{#each group.headers as header (header.id)}
						{@const sorted = header.column.getIsSorted()}
						{@const centered = header.column.columnDef.meta?.align === 'center'}
						<Table.Head class={centered ? 'text-center' : undefined}>
							{#if header.isPlaceholder}
								<!-- 占位表头 -->
							{:else if header.column.id === 'select'}
								<div class="flex justify-center">
									<DataTableSelectAll {table} />
								</div>
							{:else if header.column.getCanSort()}
								<Button
									type="button"
									variant="ghost"
									size="sm"
									class={cn(
										'h-auto cursor-pointer gap-1 px-0 font-medium hover:bg-transparent',
										centered && 'justify-center'
									)}
									onclick={() => header.column.toggleSorting(header.column.getIsSorted() === 'asc')}
								>
									{String(header.column.columnDef.header ?? '')}
									{#if sorted === 'asc'}
										<ArrowUp data-icon="inline-end" />
									{:else if sorted === 'desc'}
										<ArrowDown data-icon="inline-end" />
									{:else}
										<ArrowUpDown class="opacity-50" data-icon="inline-end" />
									{/if}
								</Button>
							{:else}
								{String(header.column.columnDef.header ?? '')}
							{/if}
						</Table.Head>
					{/each}
				</Table.Row>
			{/each}
		</Table.Header>
		<Table.Body>
			{#if showSkeleton}
				{#each Array.from({ length: SKELETON_ROWS }, (_, i) => i) as rowIndex (rowIndex)}
					<Table.Row>
						{#each Array.from({ length: columnCount }, (_, i) => i) as colIndex (colIndex)}
							<Table.Cell>
								<Skeleton
									class="h-4 rounded-full"
									style={`width: ${colIndex === 0 ? '55%' : '78%'}`}
								/>
							</Table.Cell>
						{/each}
					</Table.Row>
				{/each}
			{:else if isError}
				<Table.Row>
					<Table.Cell colspan={Math.max(columnCount, 1)}>
						<ErrorContent
							title={t('common.loadError')}
							action={onRetry ? errorAction : undefined}
						/>
					</Table.Cell>
				</Table.Row>
			{:else if rows.length === 0}
				<Table.Row>
					<Table.Cell colspan={Math.max(columnCount, 1)}>
						{#if emptyState}
							{@render emptyState()}
						{:else}
							<EmptyContent />
						{/if}
					</Table.Cell>
				</Table.Row>
			{:else}
				{#each rows as row (row.id)}
					<Table.Row>
						{#each row.getVisibleCells() as cell (cell.id)}
							<Table.Cell
								class={cn(
									'whitespace-normal',
									cell.column.columnDef.meta?.align === 'center' && 'text-center'
								)}
							>
								{#if cell.column.id === 'select'}
									<div class="flex justify-center">
										<DataTableSelectRow {row} />
									</div>
								{:else if cellSnippet}
									<div
										class={cell.column.columnDef.meta?.align === 'center'
											? 'flex w-full justify-center'
											: undefined}
									>
										{@render cellSnippet({ cell, row })}
									</div>
								{:else}
									{@const rawValue = cell.getValue()}
									{#if typeof rawValue === 'string' || typeof rawValue === 'number'}
										{rawValue}
									{/if}
								{/if}
							</Table.Cell>
						{/each}
					</Table.Row>
				{/each}
			{/if}
		</Table.Body>
		{#if showPagination && total !== undefined && page !== undefined && pageSize !== undefined}
			<Table.Footer>
				<Table.Row>
					<Table.Cell colspan={Math.max(columnCount, 1)}>
						<DataTablePagination {total} {page} {pageSize} {onPageChange} {onPageSizeChange} />
					</Table.Cell>
				</Table.Row>
			</Table.Footer>
		{/if}
	</Table.Root>
	{#if isLoading && !showSkeleton}
		<!-- 非浮层 z-index：加载遮罩盖在表格之上 -->
		<div
			class="absolute inset-0 z-10 flex items-center justify-center bg-background/40 backdrop-blur-[1px]"
		>
			<Spinner class="size-6" />
		</div>
	{/if}
</div>

{#snippet errorAction()}
	<Button size="sm" onclick={onRetry}>{t('common.retry')}</Button>
{/snippet}
