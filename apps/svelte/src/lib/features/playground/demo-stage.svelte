<script lang="ts">
	import type { Snippet } from 'svelte';
	import { cn } from '#lib/utils.js';

	/** 演示内容的展示台：居中、留白、浅底，供 orb / 计数器等视觉组件落位。 */
	let {
		class: className,
		children
	}: {
		class?: string;
		children: Snippet;
	} = $props();
</script>

<div
	class={cn(
		'flex min-h-40 flex-wrap items-center justify-center gap-6 rounded-3xl bg-muted/40 p-6',
		className
	)}
>
	{@render children()}
</div>
