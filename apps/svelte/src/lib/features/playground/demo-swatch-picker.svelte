<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import { cn } from '#lib/utils.js';

	/** 颜色色板单选：颜色值为 hex 配置数据，所以保留内联背景色（同偏好设置主题色板例外）。 */
	let {
		label,
		colors,
		value,
		onChange
	}: {
		label: string;
		colors: readonly string[];
		value: string;
		onChange: (color: string) => void;
	} = $props();
</script>

<ToggleGroup.Root
	type="single"
	spacing={2}
	{value}
	aria-label={label}
	onValueChange={(next: string) => {
		if (next) onChange(next);
	}}
>
	{#each colors as color (color)}
		{@const active = value === color}
		<ToggleGroup.Item
			value={color}
			class={cn(
				'flex size-6 min-w-0 items-center justify-center rounded-full border border-border p-0 transition-transform hover:scale-110',
				active && 'ring-2 ring-ring ring-offset-2 ring-offset-background'
			)}
			style={`background-color: ${color}`}
			aria-label={`${label} ${color}`}
			title={color}
		>
			{#if active}
				<Check class="text-white drop-shadow" />
			{/if}
		</ToggleGroup.Item>
	{/each}
</ToggleGroup.Root>
