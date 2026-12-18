<script lang="ts" generics="TData extends RowData">
	import { tick, untrack } from 'svelte';
	import type { RowData } from '@tanstack/svelte-table';
	import GripVertical from '@lucide/svelte/icons/grip-vertical';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Settings2 from '@lucide/svelte/icons/settings-2';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Checkbox } from '#lib/components/ui/checkbox/index.js';
	import * as Popover from '#lib/components/ui/popover/index.js';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';
	import {
		mergeColumnOrder,
		readColumnSetting,
		restoreColumnOrder,
		writeColumnSetting
	} from './column-setting.js';
	import type { AppTable } from './table-types.js';

	/**
	 * DataTable 列设置（对齐 React DataTableViewOptions）：
	 * - 勾选控制可隐藏列显隐（至少保留 1 个可隐藏列可见），拖拽调整可隐藏列顺序；
	 * - 按 storageKey（column-setting:{userId}:{routePath}）持久化 v2 `{hidden, order}`，兼容 v1；
	 * - 全默认时不落存储（removeItem）；重置带 200ms FLIP 回退动画（尊重 reduced-motion）。
	 */
	let {
		table,
		storageKey,
		class: className
	}: {
		table: AppTable<TData>;
		storageKey?: string;
		class?: string;
	} = $props();

	let defaultOrderIds = $state<string[]>([]);
	let orderIds = $state<string[]>([]);
	let hasRestored = $state(false);
	let open = $state(false);
	let listEl = $state<HTMLDivElement | null>(null);
	let dragId = $state<string | null>(null);
	let keyboardDrag = $state<{ id: string; startIndex: number } | null>(null);

	const columns = $derived(table.getAllLeafColumns().filter((column) => column.getCanHide()));
	const visibleCount = $derived(columns.filter((column) => column.getIsVisible()).length);

	function columnLabel(id: string): string {
		const column = table.getColumn(id);
		const header = column?.columnDef.header;

		return typeof header === 'string' ? header : id;
	}

	function isHideable(id: string): boolean {
		return table.getColumn(id)?.getCanHide() ?? false;
	}

	function applyOrder(nextOrder: string[]) {
		const allIds = table.getAllLeafColumns().map((column) => column.id);

		table.setColumnOrder(mergeColumnOrder(allIds, nextOrder, isHideable));
	}

	$effect(() => {
		const key = storageKey;

		untrack(() => {
			const defaults = table
				.getAllLeafColumns()
				.filter((column) => column.getCanHide())
				.map((column) => column.id);

			defaultOrderIds = defaults;

			if (!key) {
				orderIds = defaults;
				hasRestored = true;
				return;
			}

			const stored = readColumnSetting(key);

			if (stored.hidden.length > 0) {
				const visibility: Record<string, boolean> = {};

				for (const column of table.getAllLeafColumns()) {
					if (column.getCanHide()) visibility[column.id] = !stored.hidden.includes(column.id);
				}

				table.setColumnVisibility(visibility);
			}

			if (stored.order.length > 0) {
				const restored = restoreColumnOrder(stored.order, defaults);

				orderIds = restored;
				applyOrder(restored);
			} else {
				orderIds = defaults;
			}

			hasRestored = true;
		});
	});

	$effect(() => {
		if (!hasRestored) return;

		const key = storageKey;

		if (!key) return;

		const hidden = columns.filter((column) => !column.getIsVisible()).map((column) => column.id);
		const orderChanged = orderIds.join('\u0000') !== defaultOrderIds.join('\u0000');

		writeColumnSetting(key, { hidden, order: [...orderIds] }, hidden.length === 0 && !orderChanged);
	});

	function toggleColumn(id: string, checked: boolean) {
		const target = table.getColumn(id);

		if (!target) return;

		if (!checked && target.getIsVisible() && visibleCount <= 1) return;

		const visibility: Record<string, boolean> = {};

		for (const column of columns) {
			visibility[column.id] = column.id === id ? checked : column.getIsVisible();
		}

		table.setColumnVisibility(visibility);
	}

	function moveColumn(id: string, targetIndex: number) {
		const fromIndex = orderIds.indexOf(id);

		if (fromIndex < 0 || targetIndex < 0 || targetIndex >= orderIds.length) return;
		if (fromIndex === targetIndex) return;

		const next = [...orderIds];
		const [moved] = next.splice(fromIndex, 1);

		next.splice(targetIndex, 0, moved);
		orderIds = next;
		applyOrder(next);
	}

	function handleDrop(targetId: string) {
		const fromId = dragId;

		dragId = null;

		if (!fromId || fromId === targetId) return;

		moveColumn(fromId, orderIds.indexOf(targetId));
	}

	async function focusHandle(id: string) {
		await tick();

		const target = Array.from(
			listEl?.querySelectorAll<HTMLElement>('[data-column-handle]') ?? []
		).find((element) => element.dataset.columnHandle === id);

		target?.focus();
	}

	function handleDragKeydown(event: KeyboardEvent, id: string) {
		// 键盘排序对齐 React dnd-kit KeyboardSensor：空格 / 回车拾起，
		// 上下方向键移动，空格 / 回车放下，Esc 取消并回到拾起前位置。
		const active = keyboardDrag?.id === id;

		if (!active) {
			if (event.key === ' ' || event.key === 'Enter') {
				event.preventDefault();
				keyboardDrag = { id, startIndex: orderIds.indexOf(id) };
			}

			return;
		}

		if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
			event.preventDefault();

			const current = orderIds.indexOf(id);
			const next = current + (event.key === 'ArrowUp' ? -1 : 1);

			if (next < 0 || next >= orderIds.length) return;

			moveColumn(id, next);
			void focusHandle(id);

			return;
		}

		if (event.key === ' ' || event.key === 'Enter') {
			event.preventDefault();
			keyboardDrag = null;

			return;
		}

		if (event.key === 'Escape') {
			event.preventDefault();
			// 阻止冒泡关闭列设置 Popover：Esc 只取消当前键盘排序并还位
			event.stopPropagation();

			const startIndex = keyboardDrag?.startIndex ?? -1;

			keyboardDrag = null;

			if (startIndex >= 0) {
				moveColumn(id, startIndex);
				void focusHandle(id);
			}
		}
	}

	async function resetColumns() {
		const container = listEl;
		const before: { id: string; top: number }[] = [];

		if (container) {
			for (const row of container.querySelectorAll<HTMLElement>('[data-flip-id]')) {
				before.push({
					id: row.dataset.flipId ?? '',
					top: row.getBoundingClientRect().top
				});
			}
		}

		orderIds = [...defaultOrderIds];
		table.setColumnVisibility({});
		table.setColumnOrder([]);
		writeColumnSetting(storageKey, { hidden: [], order: [] }, true);

		await tick();

		if (!container || before.length === 0) return;
		if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

		for (const row of container.querySelectorAll<HTMLElement>('[data-flip-id]')) {
			const id = row.dataset.flipId ?? '';
			const start = before.find((item) => item.id === id)?.top;

			if (start === undefined) continue;

			const dy = start - row.getBoundingClientRect().top;

			if (Math.abs(dy) < 0.5) continue;

			row.animate([{ transform: `translateY(${dy}px)` }, { transform: 'translateY(0)' }], {
				duration: 200,
				easing: 'ease-out'
			});
		}
	}
</script>

{#if columns.length > 0}
	<Popover.Root bind:open>
		<Popover.Trigger
			class={cn(
				'inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-2.5 text-sm font-medium hover:bg-muted',
				className
			)}
		>
			<Settings2 class="size-4" />
			{t('common.datatable.columnSettings')}
		</Popover.Trigger>
		<Popover.Content align="end" class="w-60 p-0">
			<div class="flex items-center justify-between gap-2 px-3 pt-3">
				<span class="text-sm font-semibold">{t('common.datatable.columnSettings')}</span>
				<Button
					variant="ghost"
					size="icon-sm"
					aria-label={t('common.datatable.resetColumns')}
					onclick={() => void resetColumns()}
				>
					<RotateCcw />
				</Button>
			</div>
			<p class="px-3 pt-1 text-xs text-muted-foreground">
				{t('common.datatable.columnOrderHint')}
			</p>
			<div bind:this={listEl} class="flex max-h-80 flex-col gap-1 overflow-y-auto p-2" role="list">
				{#each orderIds as id (id)}
					{@const column = columns.find((item) => item.id === id)}
					{#if column}
						{@const visible = column.getIsVisible()}
						{@const canToggle = !visible || visibleCount > 1}
						<div
							class={cn(
								'flex items-center gap-1 rounded-md px-1 py-1 hover:bg-muted/60',
								(dragId === id || keyboardDrag?.id === id) && 'bg-muted opacity-60'
							)}
							role="listitem"
							data-flip-id={id}
							draggable={true}
							ondragstart={(event) => {
								keyboardDrag = null;
								dragId = id;
								event.dataTransfer?.setData('text/plain', id);
							}}
							ondragover={(event) => event.preventDefault()}
							ondrop={(event) => {
								event.preventDefault();
								handleDrop(id);
							}}
							ondragend={() => (dragId = null)}
						>
							<Button
								type="button"
								variant="ghost"
								size="icon-sm"
								class="size-7 shrink-0 cursor-grab touch-none text-muted-foreground"
								aria-label={t('common.datatable.columnDrag', { column: columnLabel(id) })}
								data-column-handle={id}
								onkeydown={(event: KeyboardEvent) => handleDragKeydown(event, id)}
							>
								<GripVertical />
							</Button>
							<Checkbox
								checked={visible}
								disabled={!canToggle}
								aria-label={columnLabel(id)}
								onCheckedChange={(checked: boolean | 'indeterminate') =>
									toggleColumn(id, checked === true)}
							/>
							<span class="flex-1 truncate text-sm">{columnLabel(id)}</span>
						</div>
					{/if}
				{/each}
			</div>
		</Popover.Content>
	</Popover.Root>
{/if}
