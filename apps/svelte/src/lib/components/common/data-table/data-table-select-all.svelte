<script lang="ts" generics="TData extends RowData">
	import type { RowData } from '@tanstack/svelte-table';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import { t } from '#lib/i18n/index.js';
	import type { AppTable } from './table-types.js';

	let { table }: { table: AppTable<TData> } = $props();

	const allSelected = $derived.by(() => {
		table.atoms.rowSelection.get();

		return table.getIsAllRowsSelected();
	});
	const someSelected = $derived.by(() => {
		table.atoms.rowSelection.get();

		return table.getIsSomeRowsSelected();
	});
</script>

<Checkbox
	aria-label={t('common.datatable.selectAll')}
	checked={allSelected}
	indeterminate={someSelected && !allSelected}
	onCheckedChange={(checked: boolean) => table.toggleAllRowsSelected(checked)}
/>
