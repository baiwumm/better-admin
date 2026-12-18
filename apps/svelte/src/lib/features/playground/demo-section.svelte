<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import { cn } from '#lib/utils.js';

	/** 单个演示区块：标题 / 描述 + 可选控件栏 + 演示内容，统一各页视觉。 */
	let {
		title,
		description,
		controls,
		class: className,
		children
	}: {
		title: string;
		description?: string;
		controls?: Snippet;
		class?: string;
		children: Snippet;
	} = $props();
</script>

<Card.Root>
	<Card.Header>
		<Card.Title class="font-bold">{title}</Card.Title>
		{#if description}
			<Card.Description class="text-xs">{description}</Card.Description>
		{/if}
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		{#if controls}
			<div class="flex flex-wrap items-end gap-x-4 gap-y-3">
				{@render controls()}
			</div>
		{/if}
		<div class={cn('flex flex-col gap-4', className)}>
			{@render children()}
		</div>
	</Card.Content>
</Card.Root>
