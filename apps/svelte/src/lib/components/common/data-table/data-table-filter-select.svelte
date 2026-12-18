<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';

	/**
	 * 通用单选筛选器：不设「全部」选项（无值展示 placeholder），
	 * 有值时可在右侧清除（对齐 React 端 DataTableFilterSelect 语义）。
	 */
	let {
		value,
		onChange,
		options,
		placeholder,
		ariaLabel,
		class: className
	}: {
		value: string | null;
		onChange: (value: string | null) => void;
		options: { value: string; label: string }[];
		placeholder: string;
		ariaLabel?: string;
		class?: string;
	} = $props();
</script>

<div class={cn('flex w-40 items-center gap-1', className)}>
	<Select.Root
		type="single"
		value={value ?? ''}
		items={options}
		onValueChange={(next: string) => onChange(next === '' ? null : next)}
	>
		<Select.Trigger class="min-w-0 flex-1" aria-label={ariaLabel ?? placeholder} size="sm">
			<Select.Value {placeholder} />
		</Select.Trigger>
		<Select.Content>
			<Select.Group>
				{#each options as option (option.value)}
					<Select.Item value={option.value} label={option.label}>{option.label}</Select.Item>
				{/each}
			</Select.Group>
		</Select.Content>
	</Select.Root>
	{#if value !== null}
		<Button
			variant="ghost"
			size="icon-sm"
			aria-label={t('common.close')}
			onclick={() => onChange(null)}
		>
			<X />
		</Button>
	{/if}
</div>
