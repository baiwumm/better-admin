<script lang="ts">
	import * as Field from '#lib/components/ui/field/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { t } from '#lib/i18n/index.js';

	const inputId = $props.id();

	let {
		value = $bindable(0),
		min = 0,
		max = 999,
		id = inputId
	}: {
		value?: number;
		min?: number;
		max?: number;
		id?: string;
	} = $props();
</script>

<Field.Field>
	<Field.Label for={id}>{t('common.column.sort')}</Field.Label>
	<Input
		{id}
		type="number"
		inputmode="numeric"
		aria-label={t('common.column.sort')}
		min={min}
		max={max}
		bind:value
	/>
</Field.Field>
