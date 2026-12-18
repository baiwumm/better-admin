<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { DeptSortItem, DeptTreeNode } from '#lib/api-types.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import EmptyContent from '#lib/components/common/empty-content.svelte';
	import { t } from '#lib/i18n/index.js';
	import DeptTree from './dept-tree.svelte';

	/**
	 * 组织树面板（组织管理 / 人员通讯录共用，对齐 React 端 DeptTreePanel）：
	 * 标题 + 计数 + 头部操作区 + 加载骨架屏 + 空态 + DeptTree。
	 */
	let {
		nodes,
		isLoading,
		isFetching = false,
		selectedId,
		onSelect,
		canReorder = false,
		onReorder,
		headerAction,
		emptyTitle,
		emptyAction
	}: {
		nodes: DeptTreeNode[];
		isLoading: boolean;
		isFetching?: boolean;
		selectedId: string | null;
		onSelect: (node: DeptTreeNode) => void;
		canReorder?: boolean;
		onReorder?: (items: DeptSortItem[]) => void;
		headerAction?: Snippet;
		emptyTitle: string;
		emptyAction?: Snippet;
	} = $props();
</script>

<!-- 组织树面板卡为自定义侧栏容器（标题与搜索栏由内部结构渲染），未使用 Card.Header/Title，属记录在案的例外 -->
<Card.Root class="gap-3 rounded-xl p-4">
	<div class="flex items-center justify-between gap-2">
		<p class="text-sm font-medium">
			{t('features.depts.tree.title')}
			<span class="ms-1 text-muted-foreground">({nodes.length})</span>
		</p>
		{@render headerAction?.()}
	</div>

	{#if isLoading}
		<!-- 骨架屏：与树行同形的占位（展开箭头 + 名称条，逐行缩进模拟层级） -->
		<div class="flex flex-col gap-1">
			{#each Array.from({ length: 6 }, (_, index) => index) as index (index)}
				<div
					class="flex items-center gap-2 rounded-lg py-2"
					style="padding-inline-start: {(index % 3) * 16 + 8}px"
				>
					<Skeleton class="size-3.5 rounded" />
					<Skeleton class="h-3.5 rounded-md" style="width: {52 - (index % 3) * 8}%" />
				</div>
			{/each}
		</div>
	{:else if nodes.length === 0}
		<EmptyContent title={emptyTitle} action={emptyAction} class="py-8" />
	{:else}
		<div class="relative">
			{#if isFetching}
				<!-- 非浮层 z-index：加载遮罩盖在组织树列表之上 -->
				<div
					class="absolute inset-0 z-10 grid place-items-center rounded-lg bg-background/30 backdrop-blur-[1px]"
				>
					<Spinner class="size-4" />
				</div>
			{/if}
			<DeptTree {nodes} {selectedId} {canReorder} {onSelect} onReorder={onReorder ?? (() => {})} />
		</div>
	{/if}
</Card.Root>
