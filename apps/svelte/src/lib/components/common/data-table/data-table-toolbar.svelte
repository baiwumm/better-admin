<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cn } from '#lib/utils.js';

	/** 表格工具栏（纯布局壳）：左侧 children + 右侧 end 追加插槽（列设置留到 M3）。 */
	let {
		children,
		end,
		class: className
	}: {
		children?: Snippet;
		end?: Snippet;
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
	</div>
</div>
