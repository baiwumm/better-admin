<script lang="ts">
	import type { Snippet } from 'svelte';
	import Inbox from '@lucide/svelte/icons/inbox';
	import * as Empty from '#lib/components/ui/empty/index.js';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';

	let {
		title,
		description,
		action,
		class: className
	}: {
		title?: string;
		description?: string;
		action?: Snippet;
		class?: string;
	} = $props();
</script>

<Empty.Root class={cn('gap-2 border-0 p-0 py-20 text-muted-foreground', className)}>
	<Empty.Header>
		<Empty.Media variant="default">
			<Inbox aria-hidden class="size-10" />
		</Empty.Media>
		<Empty.Title class="text-sm font-normal">{title ?? t('common.datatable.empty')}</Empty.Title>
		{#if description}
			<Empty.Description class="max-w-80 text-center">{description}</Empty.Description>
		{/if}
	</Empty.Header>
	{#if action}
		<Empty.Content>
			<div class="mt-2">
				{@render action()}
			</div>
		</Empty.Content>
	{/if}
</Empty.Root>
