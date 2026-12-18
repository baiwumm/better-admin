<script lang="ts">
	import type { Snippet } from 'svelte';
	import X from '@lucide/svelte/icons/x';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Separator } from '#lib/components/ui/separator/index.js';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';

	/**
	 * 批量操作悬浮条（胶囊形 ActionBar，对齐 React 端 DataTableBulkActions）：
	 * 行选中数 > 0 时固定显示在底部居中；Esc 键清空选择。
	 */
	let {
		selectedCount,
		onClear,
		children,
		class: className
	}: {
		selectedCount: number;
		onClear: () => void;
		children?: Snippet;
		class?: string;
	} = $props();
</script>

<svelte:window
	onkeydown={(event: KeyboardEvent) => {
		if (event.key === 'Escape' && selectedCount > 0) onClear();
	}}
/>

{#if selectedCount > 0}
	<!-- 非浮层 z-index：批量操作条悬浮在页面底部内容之上（z-40） -->
	<div class="pointer-events-none fixed inset-x-0 bottom-6 z-40 flex justify-center">
		<div
			aria-live="polite"
			class={cn(
				'pointer-events-auto flex items-center gap-1 rounded-full border border-border bg-popover py-1.5 ps-3 pe-1.5 shadow-lg',
				className
			)}
		>
			<span class="sr-only">{t('common.datatable.selected', { count: selectedCount })}</span>
			<Badge variant="secondary" class="mx-1 shrink-0">{selectedCount}</Badge>
			<Separator orientation="vertical" class="h-5" />
			{@render children?.()}
			<Separator orientation="vertical" class="h-5" />
			<Button
				variant="ghost"
				size="icon-sm"
				aria-label={t('common.datatable.clearSelection')}
				onclick={onClear}
			>
				<X />
			</Button>
		</div>
	</div>
{/if}
