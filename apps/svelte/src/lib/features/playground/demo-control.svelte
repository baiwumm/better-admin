<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Label } from '#lib/components/ui/label/index.js';
	import { cn } from '#lib/utils.js';

	/** 控件栏内的单个带标签控件。 */
	let {
		label,
		class: className,
		children
	}: {
		label: string;
		class?: string;
		children: Snippet;
	} = $props();
</script>

<div class={cn('flex flex-col gap-1.5', className)}>
	<Label class="text-xs font-medium text-muted-foreground">{label}</Label>
	{@render children()}
</div>
