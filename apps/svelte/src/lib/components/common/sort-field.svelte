<script lang="ts">
	import * as Field from '#lib/components/ui/field/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { t } from '#lib/i18n/index.js';

	const inputId = $props.id();

	let {
		value = $bindable(0),
		min = 0,
		max = 999,
		id = inputId,
		error = ''
	}: {
		value?: number;
		min?: number;
		max?: number;
		id?: string;
		error?: string;
	} = $props();
</script>

<!-- 自定义字段组件：根为 Field.Field，由调用方放在 Field.FieldGroup 内使用 -->
<Field.Field data-invalid={Boolean(error)}>
	<Field.FieldLabel for={id}>{t('common.column.sort')}</Field.FieldLabel>
	<Input
		{id}
		type="number"
		inputmode="numeric"
		step="1"
		aria-label={t('common.column.sort')}
		aria-invalid={Boolean(error)}
		{min}
		{max}
		bind:value
	/>
	{#if error}
		<Field.Error>{error}</Field.Error>
	{/if}
</Field.Field>
