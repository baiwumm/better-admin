<script lang="ts">
	import type { DeptTreeNode } from '#lib/api-types.js';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import GripVertical from '@lucide/svelte/icons/grip-vertical';
	import { Button } from '#lib/components/ui/button/index.js';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';
	import DeptTreeItem from './dept-tree-item.svelte';

	/**
	 * 组织树节点行（递归）：展开/收起、选中、同级拖拽（原生 HTML5 DnD）与
	 * 键盘排序（拖拽把手聚焦后 ↑/↓ 步进移动）；停用组织整行置灰。
	 */
	let {
		node,
		depth,
		expanded,
		selectedId,
		canReorder,
		dragId,
		dragOverId,
		onSelect,
		onToggle,
		onDragStart,
		onDragOverTarget,
		onDropTarget,
		onDragEnd,
		onKeyMove
	}: {
		node: DeptTreeNode;
		depth: number;
		expanded: Set<string> | null;
		selectedId: string | null;
		canReorder: boolean;
		dragId: string | null;
		dragOverId: string | null;
		onSelect: (node: DeptTreeNode) => void;
		onToggle: (id: string) => void;
		onDragStart: (id: string) => void;
		onDragOverTarget: (id: string) => void;
		onDropTarget: (id: string) => void;
		onDragEnd: () => void;
		onKeyMove: (id: string, step: -1 | 1) => void;
	} = $props();

	const hasChildren = $derived(node.children.length > 0);
	const isExpanded = $derived(expanded === null || expanded.has(node.id));
	const isSelected = $derived(node.id === selectedId);
	const isDropTarget = $derived(dragOverId === node.id && dragId !== node.id);
</script>

<div class="my-1">
	<div
		class={cn(
			'group flex w-full cursor-pointer items-center gap-1 rounded-lg py-2 pe-2 text-start text-sm transition-colors',
			'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden',
			isSelected ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/60',
			node.status === 'disabled' && 'text-muted-foreground',
			dragId === node.id && 'opacity-70',
			isDropTarget && 'ring-2 ring-primary/60'
		)}
		role="button"
		tabindex="0"
		style="padding-inline-start: {depth * 16 + 8}px"
		onclick={() => onSelect(node)}
		onkeydown={(event: KeyboardEvent) => {
			if (event.key === 'Enter' || event.key === ' ') {
				event.preventDefault();
				onSelect(node);
			}
		}}
		ondragover={(event: DragEvent) => {
			if (!canReorder || !dragId || dragId === node.id) return;

			event.preventDefault();
			if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
			onDragOverTarget(node.id);
		}}
		ondrop={(event: DragEvent) => {
			if (!canReorder || !dragId || dragId === node.id) return;

			event.preventDefault();
			onDropTarget(node.id);
		}}
	>
		{#if canReorder}
			<!-- 拖拽把手：原生 DnD 起点 + 键盘 ↑/↓ 同级步进移动 -->
			<Button
				type="button"
				variant="ghost"
				size="icon-xs"
				class="h-auto w-auto min-w-0 cursor-grab touch-none rounded p-0.5 text-muted-foreground opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 active:cursor-grabbing"
				aria-label={t('features.depts.tree.dragHandle')}
				draggable="true"
				onpointerdown={(event: PointerEvent) => event.stopPropagation()}
				onclick={(event: MouseEvent) => event.stopPropagation()}
				ondragstart={(event: DragEvent) => {
					event.stopPropagation();
					event.dataTransfer?.setData('text/plain', node.id);
					if (event.dataTransfer) event.dataTransfer.effectAllowed = 'move';
					onDragStart(node.id);
				}}
				ondragend={() => onDragEnd()}
				onkeydown={(event: KeyboardEvent) => {
					if (event.key === 'ArrowUp') {
						event.preventDefault();
						event.stopPropagation();
						onKeyMove(node.id, -1);
					} else if (event.key === 'ArrowDown') {
						event.preventDefault();
						event.stopPropagation();
						onKeyMove(node.id, 1);
					}
				}}
			>
				<GripVertical />
			</Button>
		{/if}
		<Button
			type="button"
			variant="ghost"
			size="icon-xs"
			aria-label={isExpanded ? t('features.depts.tree.collapse') : t('features.depts.tree.expand')}
			class={cn(
				'h-auto w-auto min-w-0 rounded p-0.5 text-muted-foreground hover:bg-transparent hover:text-foreground',
				!hasChildren && 'invisible'
			)}
			onclick={(event: MouseEvent) => {
				event.stopPropagation();
				if (hasChildren) onToggle(node.id);
			}}
		>
			<ChevronRight
				class={cn(
					'size-3.5 transition-transform duration-200 ease-out',
					isExpanded && hasChildren && 'rotate-90'
				)}
			/>
		</Button>
		<span class="min-w-0 flex-1 truncate">{node.name}</span>
		{#if node.status === 'disabled'}
			<span class="shrink-0 text-xs text-muted-foreground">
				{t('features.depts.status.disabled')}
			</span>
		{/if}
	</div>

	{#if isExpanded && hasChildren}
		<div>
			{#each node.children as child (child.id)}
				<DeptTreeItem
					node={child}
					depth={depth + 1}
					{expanded}
					{selectedId}
					{canReorder}
					{dragId}
					{dragOverId}
					{onSelect}
					{onToggle}
					{onDragStart}
					{onDragOverTarget}
					{onDropTarget}
					{onDragEnd}
					{onKeyMove}
				/>
			{/each}
		</div>
	{/if}
</div>
