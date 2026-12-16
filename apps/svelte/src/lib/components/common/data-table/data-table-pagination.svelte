<script lang="ts">
	import ChevronLeft from '@lucide/svelte/icons/chevron-left';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import ChevronsLeft from '@lucide/svelte/icons/chevrons-left';
	import ChevronsRight from '@lucide/svelte/icons/chevrons-right';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import { t } from '#lib/i18n/index.js';
	import { PAGE_SIZE_OPTIONS, getPageItems } from './pagination.js';

	let {
		page,
		pageSize,
		total,
		onPageChange,
		onPageSizeChange
	}: {
		page: number;
		pageSize: number;
		total: number;
		onPageChange?: (page: number) => void;
		onPageSizeChange?: (pageSize: number) => void;
	} = $props();

	const pageCount = $derived(Math.max(1, Math.ceil(total / pageSize)));
	const rangeStart = $derived(total === 0 ? 0 : (page - 1) * pageSize + 1);
	const rangeEnd = $derived(Math.min(page * pageSize, total));
	const pageItems = $derived(getPageItems(page, pageCount));
	const sizeItems = PAGE_SIZE_OPTIONS.map((size) => ({
		value: String(size),
		label: t('common.datatable.pageSizeItem', { count: size })
	}));

	function go(target: number) {
		if (target < 1 || target > pageCount || target === page) return;
		onPageChange?.(target);
	}
</script>

<div class="grid w-full grid-cols-1 items-center gap-3 sm:grid-cols-[1fr_auto_1fr]">
	<div class="flex items-center text-sm text-muted-foreground">
		{t('common.datatable.rangeTotal', { start: rangeStart, end: rangeEnd, total })}
	</div>

	<div class="flex items-center justify-start gap-1 sm:justify-center">
		<Button
			variant="ghost"
			size="icon-sm"
			class="hidden sm:inline-flex"
			aria-label={t('common.datatable.firstPage')}
			disabled={page <= 1}
			onclick={() => go(1)}
		>
			<ChevronsLeft class="size-4" />
		</Button>
		<Button
			variant="ghost"
			size="icon-sm"
			aria-label={t('features.myNotices.paginationPrev')}
			disabled={page <= 1}
			onclick={() => go(page - 1)}
		>
			<ChevronLeft class="size-4" />
		</Button>
		{#each pageItems as item, index (item === 'ellipsis' ? `e-${index}` : item)}
			{#if item === 'ellipsis'}
				<span class="px-1 text-sm text-muted-foreground">…</span>
			{:else}
				<Button
					variant={item === page ? 'default' : 'ghost'}
					size="icon-sm"
					aria-label={String(item)}
					aria-current={item === page ? 'page' : undefined}
					onclick={() => go(item)}
				>
					{item}
				</Button>
			{/if}
		{/each}
		<Button
			variant="ghost"
			size="icon-sm"
			aria-label={t('features.myNotices.paginationNext')}
			disabled={page >= pageCount}
			onclick={() => go(page + 1)}
		>
			<ChevronRight class="size-4" />
		</Button>
		<Button
			variant="ghost"
			size="icon-sm"
			class="hidden sm:inline-flex"
			aria-label={t('common.datatable.lastPage')}
			disabled={page >= pageCount}
			onclick={() => go(pageCount)}
		>
			<ChevronsRight class="size-4" />
		</Button>
	</div>

	<div class="flex items-center justify-start sm:justify-end">
		<Select.Root
			type="single"
			value={String(pageSize)}
			items={sizeItems}
			onValueChange={(value) => {
				const next = Number(value);

				if (Number.isFinite(next) && next !== pageSize) onPageSizeChange?.(next);
			}}
		>
			<Select.Trigger
				class="min-w-30"
				aria-label={t('common.datatable.pageSizeLabel')}
				size="sm"
			>
				<Select.Value placeholder={String(pageSize)} />
			</Select.Trigger>
			<Select.Content>
				{#each sizeItems as item (item.value)}
					<Select.Item value={item.value} label={item.label}>{item.label}</Select.Item>
				{/each}
			</Select.Content>
		</Select.Root>
	</div>
</div>
