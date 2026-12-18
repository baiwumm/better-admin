<script lang="ts">
	import type { Snippet } from 'svelte';
	import { untrack } from 'svelte';
	import { flip } from 'svelte/animate';
	import { fade } from 'svelte/transition';
	import { cn } from '#lib/utils.js';
	import AnimatedCounterDigit from './animated-counter-digit.svelte';
	import { format, measure, toCells, type Grouping } from './animated-counter-utils.js';

	/**
	 * 数字滚动计数器（对齐 React 端 rare-ui `animated-counter`，MIT）：
	 * 每列滚轮由 motion spring 驱动（见 AnimatedCounterDigit），列位移用 Svelte FLIP，
	 * 进出场淡入淡出；前缀 / 后缀支持 snippet 或纯字符串。
	 */
	let {
		value,
		decimals = 0,
		duration = 0.6,
		padStart = 1,
		separator = ',',
		decimalSeparator = '.',
		grouping = 'western',
		prefix,
		suffix,
		class: className
	}: {
		value: number;
		decimals?: number;
		duration?: number;
		padStart?: number;
		separator?: string;
		decimalSeparator?: string;
		grouping?: Grouping;
		prefix?: Snippet | string;
		suffix?: Snippet | string;
		class?: string;
	} = $props();

	let reduced = $state(false);

	$effect(() => {
		if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;

		const media = window.matchMedia('(prefers-reduced-motion: reduce)');
		const update = () => (reduced = media.matches);

		update();
		media.addEventListener?.('change', update);

		return () => media.removeEventListener?.('change', update);
	});

	const shape = $derived(measure(value, decimals, padStart, duration));
	const chars = $derived(format(shape, separator, decimalSeparator, grouping));
	const cells = $derived(toCells(chars, shape.width));
	const negative = $derived(shape.amount < 0 && shape.scaled > 0);

	// 变化方向：递减时滚轮反向（绕远路）
	let previous = $state<number | null>(null);
	let dir = $state(1);

	$effect.pre(() => {
		const amount = shape.amount;

		if (previous !== null && amount !== previous) {
			dir = amount >= previous ? 1 : -1;
		}
		previous = amount;
	});

	// 挂载时各列的起始面；后出现的列从 0 滚入
	const seed: Record<number, number> = {};

	for (const cell of untrack(() => cells)) {
		if (cell.kind === 'digit') seed[cell.key] = cell.digit;
	}

	const moveDuration = $derived(reduced ? 0 : shape.pace * 1000);
	const fadeDuration = $derived(reduced ? 0 : 180);
</script>

<span class={cn('inline-flex items-center tabular-nums', className)} data-slot="animated-counter">
	{#if typeof prefix === 'string'}
		<span class="inline-block">{prefix}</span>
	{:else if prefix}
		<span class="inline-block">{@render prefix()}</span>
	{/if}

	<span class="sr-only">{negative ? '-' : ''}{chars}</span>

	<span aria-hidden="true" class="inline-flex items-center select-none">
		{#if negative}
			<span class="inline-block">-</span>
		{/if}
		{#each cells as cell (cell.key)}
			<span
				class="inline-block"
				in:fade={{ duration: fadeDuration }}
				out:fade={{ duration: fadeDuration }}
				animate:flip={{ duration: moveDuration }}
			>
				{#if cell.kind === 'digit'}
					<AnimatedCounterDigit
						digit={cell.digit}
						{dir}
						duration={shape.pace}
						from={seed[cell.key] ?? 0}
						{reduced}
					/>
				{:else}
					<span class="inline-block" data-slot="animated-counter-mark">{cell.char}</span>
				{/if}
			</span>
		{/each}
	</span>

	{#if typeof suffix === 'string'}
		<span class="inline-block">{suffix}</span>
	{:else if suffix}
		<span class="inline-block">{@render suffix()}</span>
	{/if}
</span>
