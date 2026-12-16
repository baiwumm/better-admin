<script lang="ts">
	import type { Snippet } from 'svelte';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import { cn } from '#lib/utils.js';

	let {
		title,
		description,
		action,
		class: className
	}: {
		title: string;
		description?: string;
		action?: Snippet;
		class?: string;
	} = $props();
</script>

<div
	class={cn(
		'flex flex-col items-center justify-center gap-2 py-20 text-muted-foreground',
		className
	)}
	role="alert"
>
	<TriangleAlert aria-hidden class="size-10 text-destructive" />
	<p class="text-sm font-medium text-foreground">{title}</p>
	{#if description}
		<p class="max-w-80 text-center text-sm">{description}</p>
	{/if}
	{#if action}
		<div class="mt-2">
			{@render action()}
		</div>
	{/if}
</div>
