<script lang="ts" generics="TData extends RowData">
	import type { RowData } from '@tanstack/svelte-table';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { t } from '#lib/i18n/index.js';
	import type { AppRow } from './table-types.js';

	let { row }: { row: AppRow<TData> } = $props();

	const selected = $derived.by(() => {
		row.getIsSelected();

		return row.getIsSelected();
	});
	const canSelect = $derived(row.getCanSelect());
</script>

<Checkbox
	aria-label={t('common.datatable.selectRow')}
	checked={selected}
	disabled={!canSelect}
	onCheckedChange={(checked: boolean) => row.toggleSelected(checked)}
/>
