<script lang="ts">
	import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
	import { fromStore, toStore } from 'svelte/store';
	import { goto } from '$app/navigation';
	import type { DeptTreeNode } from '#lib/api-types.js';
	import EmptyContent from '#lib/components/common/empty-content.svelte';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import { t } from '#lib/i18n/index.js';
	import { DEPTS_TREE_QUERY_KEY, fetchDeptTree } from './dept-api.js';
	import OrgChartView from './org-chart-view.svelte';

	/**
	 * 组织架构图谱页（对齐 React 端 OrgChartPage）：Svelte Flow 只读可视化。
	 *
	 * - 数据源复用 GET /org/depts/tree（与组织管理 / 通讯录共享缓存），无新契约；
	 * - 不设图谱虚拟根节点，顶级组织直接作为根层；默认仅展开前两级，
	 *   更深层级收起（点击节点底部折叠钮展开）；
	 * - 图谱组件随页面懒加载（@xyflow/svelte 不进主包）；
	 * - 节点点击跳转通讯录统一 URL Query（/org/directory?deptId=xxx）。
	 */
	const treeOptions = toStore(() => ({
		queryKey: DEPTS_TREE_QUERY_KEY,
		queryFn: fetchDeptTree,
		placeholderData: keepPreviousData,
		staleTime: 0
	}));
	const treeQuery = createQuery(treeOptions);
	const treeState = fromStore(treeQuery);
	const tree = $derived<DeptTreeNode[]>(treeState.current.data ?? []);

	/** 节点点击 → 通讯录按组织筛选（URL Query 规范） */
	function handleNodeClick(deptId: string) {
		void goto(`/org/directory?deptId=${encodeURIComponent(deptId)}`);
	}
</script>

<div class="flex h-full min-h-0 flex-col">
	<!-- 图谱容器卡仅承载画布区域，无标题，属记录在案的例外 -->
	<Card.Root class="min-h-120 flex-1 overflow-hidden">
		{#if treeState.current.isLoading}
			<div class="flex h-full flex-col items-center justify-center gap-3 p-6">
				<Skeleton class="h-28 w-60 rounded-xl" />
				<div class="flex gap-8">
					<Skeleton class="h-28 w-60 rounded-xl" />
					<Skeleton class="h-28 w-60 rounded-xl" />
				</div>
				<div class="flex gap-8">
					<Skeleton class="h-28 w-60 rounded-xl" />
					<Skeleton class="h-28 w-60 rounded-xl" />
					<Skeleton class="h-28 w-60 rounded-xl" />
				</div>
			</div>
		{:else if tree.length === 0}
			<EmptyContent class="h-full py-8" title={t('features.chart.empty')} />
		{:else}
			<OrgChartView {tree} onNodeClick={handleNodeClick} />
		{/if}
	</Card.Root>
</div>
