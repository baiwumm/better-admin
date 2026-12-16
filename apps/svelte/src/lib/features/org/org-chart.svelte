<script lang="ts">
	import type { DeptTreeNode } from '#lib/api-types.js';
	import type { Edge, Node } from '@xyflow/svelte';
	import { Background, BackgroundVariant, Controls, SvelteFlow } from '@xyflow/svelte';
	import '@xyflow/svelte/dist/style.css';
	import { layoutDeptForest, filterVisibleTree } from './org-chart-layout.js';
	import DeptChartNode from './org-chart-node.svelte';
	import type { DeptNodeData } from './org-chart-types.js';

	/**
	 * 组织架构图谱（Svelte Flow 只读封装，对齐 React 端 OrgChart，随图谱页面懒加载）。
	 *
	 * 交互边界（勿放宽为流程编辑器）：
	 * - 允许：画布平移 / 缩放 / Fit View（Controls）/ 点击节点 / 折叠展开组织节点；
	 * - 禁用：节点拖拽、连线创建与编辑、双击缩放（误触）。
	 *
	 * 暗色适配：Svelte Flow 的 style.css 通过 `.dark .svelte-flow` 切暗色变量，
	 * mode-watcher 在 `<html>` 上切换 `.dark`，因此无需额外 colorMode 配置。
	 */
	const nodeTypes = { dept: DeptChartNode };

	let {
		tree,
		collapsed,
		onToggle,
		onNodeClick
	}: {
		/** 全量组织树（GET /org/depts/tree，顶级组织为根层） */
		tree: DeptTreeNode[];
		/** 收起节点 id 集合（空集 = 全展开） */
		collapsed: Set<string>;
		onToggle: (id: string) => void;
		/** 节点点击（携带组织 id，页面负责跳转通讯录） */
		onNodeClick: (deptId: string) => void;
	} = $props();

	const nodes = $derived.by<Node<DeptNodeData, 'dept'>[]>(() => {
		const positions = layoutDeptForest(filterVisibleTree(tree, collapsed));
		const list: Node<DeptNodeData, 'dept'>[] = [];

		const walk = (node: DeptTreeNode) => {
			const position = positions.get(node.id);

			if (position) {
				list.push({
					id: node.id,
					position,
					type: 'dept',
					data: {
						childCount: node.children.length,
						dept: node,
						expandable: node.children.length > 0,
						isCollapsed: collapsed.has(node.id),
						onToggle
					}
				});
			}

			if (!collapsed.has(node.id)) {
				for (const child of node.children) {
					walk(child);
				}
			}
		};

		for (const root of tree) {
			walk(root);
		}

		return list;
	});

	const edges = $derived.by<Edge[]>(() => {
		const list: Edge[] = [];

		const walk = (node: DeptTreeNode) => {
			if (collapsed.has(node.id)) return;

			for (const child of node.children) {
				list.push({
					id: `${node.id}->${child.id}`,
					source: node.id,
					target: child.id,
					type: 'smoothstep'
				});
			}

			for (const child of node.children) {
				walk(child);
			}
		};

		for (const root of tree) {
			walk(root);
		}

		return list;
	});
</script>

<div class="h-full w-full">
	<SvelteFlow
		class="h-full w-full"
		fitView
		fitViewOptions={{ maxZoom: 1, padding: 0.15 }}
		maxZoom={1.5}
		minZoom={0.15}
		{nodes}
		{edges}
		{nodeTypes}
		nodesDraggable={false}
		nodesConnectable={false}
		edgesFocusable={false}
		elementsSelectable={false}
		zoomOnDoubleClick={false}
		onnodeclick={({ node }) => onNodeClick(node.id)}
	>
		<Background variant={BackgroundVariant.Dots} gap={24} size={1.5} />
		<Controls position="bottom-right" showLock={false} />
	</SvelteFlow>
</div>
