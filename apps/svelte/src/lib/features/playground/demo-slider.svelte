<script lang="ts">
	import { Slider } from '#lib/components/ui/slider/index.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';
	import { cn } from '#lib/utils.js';

	/** 带输出值的紧凑滑块（单值）。 */
	let {
		label,
		value,
		minValue,
		maxValue,
		step = 1,
		formatOptions,
		onChange,
		class: className
	}: {
		label: string;
		value: number;
		minValue: number;
		maxValue: number;
		step?: number;
		formatOptions?: Intl.NumberFormatOptions;
		onChange: (value: number) => void;
		class?: string;
	} = $props();

	const id = $props.id();
	const display = $derived(
		new Intl.NumberFormat(languageStore.language, formatOptions).format(value)
	);
</script>

<div class={cn('flex w-48 items-center gap-2', className)}>
	<Slider
		{id}
		type="single"
		min={minValue}
		max={maxValue}
		{step}
		{value}
		aria-label={label}
		class="flex-1"
		onValueChange={(next: number) => onChange(next)}
	/>
	<span class="w-12 shrink-0 text-end text-xs text-muted-foreground tabular-nums">
		{display}
	</span>
</div>
