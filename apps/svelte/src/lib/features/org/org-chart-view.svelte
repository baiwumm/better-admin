<script lang="ts">
	import type { DeptTreeNode } from '#lib/api-types.js';
	import { untrack } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import { collectDefaultCollapsed } from './org-chart-layout.js';

	/**
	 * 图谱视图宿主（对齐 React 端 OrgChartView）：组织树就绪后才挂载，
	 * 折叠集合以「仅展开前两级」为初始值，后续树刷新不重置用户已展开/收起状态；
	 * 图谱组件随视图懒加载（@xyflow/svelte 不进主包）。
	 */
	let {
		tree,
		onNodeClick
	}: {
		tree: DeptTreeNode[];
		onNodeClick: (deptId: string) => void;
	} = $props();

	// 收起节点集合（折叠仅影响图谱视图，不改动组织数据）；树数据就绪后挂载惰性初始化
	let collapsed = $state<SvelteSet<string>>(
		untrack(() => new SvelteSet(collectDefaultCollapsed(tree)))
	);

	function toggleCollapse(id: string) {
		const next = new SvelteSet(collapsed);

		if (next.has(id)) {
			next.delete(id);
		} else {
			next.add(id);
		}

		collapsed = next;
	}

	const chartImport = import('./org-chart.svelte');
</script>

{#await chartImport}
	<div class="flex h-full flex-col items-center justify-center gap-3 p-6">
		<Skeleton class="h-28 w-60 rounded-xl" />
		<div class="flex gap-8">
			<Skeleton class="h-28 w-60 rounded-xl" />
			<Skeleton class="h-28 w-60 rounded-xl" />
		</div>
	</div>
{:then { default: OrgChart }}
	<OrgChart {tree} {collapsed} onToggle={toggleCollapse} {onNodeClick} />
{/await}
