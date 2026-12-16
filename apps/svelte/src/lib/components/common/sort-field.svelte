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

<Field.Field data-invalid={Boolean(error)}>
	<Field.Label for={id}>{t('common.column.sort')}</Field.Label>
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
