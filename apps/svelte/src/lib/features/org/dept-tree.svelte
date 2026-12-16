<script lang="ts">
	import type { DeptSortItem, DeptTreeNode } from '#lib/api-types.js';
	import { SvelteSet } from 'svelte/reactivity';
	import {
		buildDeptReorderItems,
		buildDeptSiblingMap,
		buildDeptStepReorderItems,
		collectDeptIds
	} from './dept-tree-utils.js';
	import DeptTreeItem from './dept-tree-item.svelte';

	/**
	 * 组织树（左栏，对齐 React 端 DeptTree）：递归渲染 DeptTreeNode，支持展开/收起
	 * 与同级拖拽排序（原生 HTML5 DnD，替代 React 端 @dnd-kit）。
	 *
	 * - 展开状态用 Set | null 表达（null = 全展开默认态，随数据动态生效）；
	 * - 拖拽结束由根部统一回调整组新顺序（整组重编号 sort = len-1-idx，
	 *   数字越大越靠前），扁平映射定位 active 所属兄弟组后由页面提交后端；
	 * - 停用组织整行置灰；拖拽把手仅 canReorder 时渲染。
	 */
	let {
		nodes,
		selectedId,
		canReorder,
		onSelect,
		onReorder
	}: {
		nodes: DeptTreeNode[];
		selectedId: string | null;
		canReorder: boolean;
		onSelect: (node: DeptTreeNode) => void;
		onReorder: (items: DeptSortItem[]) => void;
	} = $props();

	// null = 全展开（默认态）
	let expanded = $state<SvelteSet<string> | null>(null);
	let dragId = $state<string | null>(null);
	let dragOverId = $state<string | null>(null);

	const siblingMap = $derived(buildDeptSiblingMap(nodes));

	function handleToggle(id: string) {
		if (expanded === null) {
			// 从「全展开」切换到显式集合：先收录全部节点 id 再移除目标
			expanded = new SvelteSet(collectDeptIds(nodes).filter((nodeId) => nodeId !== id));

			return;
		}

		const next = new SvelteSet(expanded);

		if (next.has(id)) {
			next.delete(id);
		} else {
			next.add(id);
		}

		expanded = next;
	}

	function handleDragStart(id: string) {
		dragId = id;
		dragOverId = null;
	}

	function handleDragOver(targetId: string) {
		if (!dragId || dragId === targetId) return;

		const fromGroup = siblingMap.get(dragId);

		if (!fromGroup || !fromGroup.siblings.some((sibling) => sibling.id === targetId)) return;

		dragOverId = targetId;
	}

	function handleDrop(targetId: string) {
		if (!dragId || dragId === targetId) {
			handleDragEnd();

			return;
		}

		const group = siblingMap.get(dragId);

		if (group) {
			const items = buildDeptReorderItems(group, dragId, targetId);

			if (items) onReorder(items);
		}

		handleDragEnd();
	}

	function handleDragEnd() {
		dragId = null;
		dragOverId = null;
	}

	function handleKeyMove(id: string, step: -1 | 1) {
		const group = siblingMap.get(id);

		if (!group) return;

		const items = buildDeptStepReorderItems(group, id, step);

		if (items) onReorder(items);
	}
</script>

{#each nodes as node (node.id)}
	<DeptTreeItem
		{node}
		depth={0}
		{expanded}
		{selectedId}
		{canReorder}
		{dragId}
		{dragOverId}
		{onSelect}
		onToggle={handleToggle}
		onDragStart={handleDragStart}
		onDragOverTarget={handleDragOver}
		onDropTarget={handleDrop}
		onDragEnd={handleDragEnd}
		onKeyMove={handleKeyMove}
	/>
{/each}
