<script lang="ts">
	import type { Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import { Button } from '#lib/components/ui/button/index.js';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';

	interface Props {
		title: string;
		description: string;
		icon?: Snippet;
		extra?: Snippet;
		/** fullscreen 占满视口（错误跳转的独立页）；embedded 撑满父容器（/exception/* 菜单页） */
		variant?: 'fullscreen' | 'embedded';
	}

	let { title, description, icon, extra, variant = 'fullscreen' }: Props = $props();
</script>

<div
	class={cn(
		'flex w-full flex-col items-center justify-center bg-background px-6 text-center text-foreground',
		variant === 'embedded' ? 'h-full min-h-[50vh]' : 'min-h-svh'
	)}
>
	{#if icon}
		<div class="mx-auto mb-6 [&_svg]:size-24 [&_svg]:text-muted-foreground">{@render icon()}</div>
	{/if}
	<h1 class="text-2xl font-semibold">{title}</h1>
	<p class="mt-2 text-sm leading-normal text-muted-foreground">{description}</p>
	<div class="mt-8 flex items-center justify-center gap-3">
		{#if extra}
			{@render extra()}
		{:else}
			<Button variant="outline" onclick={() => history.back()}>{t('common.goBack')}</Button>
			<Button onclick={() => void goto('/')}>{t('common.backHome')}</Button>
		{/if}
	</div>
</div>
