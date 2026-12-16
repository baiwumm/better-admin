<script lang="ts">
	import Search from '@lucide/svelte/icons/search';
	import X from '@lucide/svelte/icons/x';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as InputGroup from '#lib/components/ui/input-group/index.js';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';

	/** 列表工具栏搜索输入（提交式）：Enter 触发 onsubmit、输入框内置清除按钮。 */
	let {
		value = $bindable(''),
		placeholder,
		ariaLabel,
		onsubmit,
		onclear,
		class: className
	}: {
		value?: string;
		placeholder?: string;
		ariaLabel?: string;
		onsubmit?: () => void;
		onclear?: () => void;
		class?: string;
	} = $props();
</script>

<div class={cn('relative', className)}>
	<InputGroup.Root>
		<InputGroup.Addon>
			<Search class="size-4 text-muted-foreground" />
		</InputGroup.Addon>
		<InputGroup.Input
			{placeholder}
			aria-label={ariaLabel ?? placeholder}
			spellcheck={false}
			bind:value
			onkeydown={(event: KeyboardEvent) => {
				if (event.key === 'Enter') {
					event.preventDefault();
					onsubmit?.();
				}
			}}
		/>
		{#if value}
			<InputGroup.Addon align="inline-end">
				<Button
					type="button"
					variant="ghost"
					size="icon-xs"
					aria-label={t('common.close')}
					onclick={() => {
						value = '';
						onclear?.();
					}}
				>
					<X class="size-4" />
				</Button>
			</InputGroup.Addon>
		{/if}
	</InputGroup.Root>
</div>
