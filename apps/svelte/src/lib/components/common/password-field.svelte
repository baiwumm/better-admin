<script lang="ts">
	import Eye from '@lucide/svelte/icons/eye';
	import EyeOff from '@lucide/svelte/icons/eye-off';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as InputGroup from '#lib/components/ui/input-group/index.js';
	import { t } from '#lib/i18n/index.js';

	/**
	 * 表单内密码输入框（可见性切换）：对齐 React 端 PasswordField —
	 * 支持 Label / FieldError / Description 完整字段结构。
	 */
	let {
		label,
		value = $bindable(''),
		placeholder,
		error,
		description,
		autoComplete = 'new-password',
		id,
		name,
		disabled = false,
		ariaLabel
	}: {
		label?: string;
		value?: string;
		placeholder?: string;
		error?: string;
		description?: string;
		autoComplete?: 'new-password' | 'current-password' | 'off' | 'on';
		id?: string;
		name?: string;
		disabled?: boolean;
		ariaLabel?: string;
	} = $props();

	let isVisible = $state(false);
</script>

<Field.Field data-invalid={Boolean(error)}>
	{#if label}
		<Field.Label for={id}>{label}</Field.Label>
	{/if}
	<InputGroup.Root>
		<InputGroup.Input
			{id}
			{name}
			{disabled}
			aria-label={ariaLabel ?? label}
			aria-invalid={Boolean(error)}
			{placeholder}
			autocomplete={autoComplete}
			type={isVisible ? 'text' : 'password'}
			bind:value
		/>
		<InputGroup.Addon align="inline-end">
			<Button
				type="button"
				variant="ghost"
				size="icon-xs"
				aria-label={isVisible ? t('common.password.hide') : t('common.password.show')}
				onclick={() => (isVisible = !isVisible)}
			>
				{#if isVisible}
					<EyeOff class="size-4" />
				{:else}
					<Eye class="size-4" />
				{/if}
			</Button>
		</InputGroup.Addon>
	</InputGroup.Root>
	{#if error}
		<Field.Error>{error}</Field.Error>
	{:else if description}
		<Field.Description>{description}</Field.Description>
	{/if}
</Field.Field>
