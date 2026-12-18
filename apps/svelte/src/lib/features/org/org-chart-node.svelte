<script lang="ts">
	import * as Avatar from '#lib/components/ui/avatar/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';
	import { Handle, Position, type NodeProps } from '@xyflow/svelte';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronUp from '@lucide/svelte/icons/chevron-up';
	import Network from '@lucide/svelte/icons/network';
	import UserRound from '@lucide/svelte/icons/user-round';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';
	import { CHART_NODE_HEIGHT, CHART_NODE_WIDTH } from './org-chart-layout.js';
	import type { DeptChartNodeType } from './org-chart-types.js';

	/**
	 * 组织架构图谱自定义节点（只读卡片，对齐 React 端 DeptChartNode）：
	 * - 尺寸固定（CHART_NODE_WIDTH/HEIGHT），是手写树布局正确性的前提；
	 * - 折叠 / 展开为节点底部悬浮圆钮，外层拦截 click 冒泡防止误触节点跳转；
	 * - Handle 隐藏（只读图谱无连线交互，仅作连线锚点）；
	 * - 停用组织整卡去饱和 + 降透明。
	 */
	let { data }: NodeProps<DeptChartNodeType> = $props();

	const dept = $derived(data.dept);
	const isDisabled = $derived(dept.status === 'disabled');
	const leaderName = $derived(dept.leaderName ?? null);
</script>

<!-- 图谱节点卡为固定尺寸自定义节点（头部行为 Canvas 节点布局而定制），未使用 Card.Header/Title，属记录在案的例外 -->
<Card.Root
	class={cn(
		'group/node relative gap-2 overflow-visible p-3 transition-all duration-200 hover:-translate-y-1',
		isDisabled && 'opacity-70 saturate-50'
	)}
	style="width: {CHART_NODE_WIDTH}px; height: {CHART_NODE_HEIGHT}px"
>
	<!-- 只读图谱：Handle 仅作父子连线锚点，隐藏且不可连 -->
	<Handle type="target" position={Position.Top} isConnectable={false} class="invisible" />
	<Handle type="source" position={Position.Bottom} isConnectable={false} class="invisible" />

	<!-- 头部：组织名称（截断时 Tooltip 全名）+ 状态 Badge -->
	<div class="flex min-w-0 flex-row items-center gap-2 p-0">
		<Tooltip.Root>
			<Tooltip.Trigger class="max-w-full min-w-0">
				<span class="block truncate text-[13px] font-semibold">{dept.name}</span>
			</Tooltip.Trigger>
			<Tooltip.Content>{dept.name}</Tooltip.Content>
		</Tooltip.Root>
		<Badge class="ms-auto shrink-0" variant={isDisabled ? 'outline' : 'secondary'}>
			{t(isDisabled ? 'features.depts.status.disabled' : 'features.depts.status.enabled')}
		</Badge>
	</div>

	<!-- 负责人区（核心）：圆形头像 + 姓名 / 组织编码两行 -->
	<div class="min-w-0">
		{#if leaderName}
			<Tooltip.Root>
				<Tooltip.Trigger class="flex min-w-0 cursor-default items-center gap-2.5">
					<Avatar.Root size="sm" class="size-7 shrink-0">
						{#if dept.leaderAvatar}
							<Avatar.Image alt={leaderName} src={dept.leaderAvatar} />
						{/if}
						<Avatar.Fallback class="text-xs">{leaderName.charAt(0)}</Avatar.Fallback>
					</Avatar.Root>
					<div class="flex min-w-0 flex-col justify-center">
						<span class="truncate text-xs font-semibold text-foreground">{leaderName}</span>
						{#if dept.code}
							<span class="truncate font-mono text-[11px] leading-4 text-muted-foreground">
								{dept.code}
							</span>
						{/if}
					</div>
				</Tooltip.Trigger>
				<Tooltip.Content>
					{t('features.chart.leaderLabel', { name: leaderName })}
				</Tooltip.Content>
			</Tooltip.Root>
		{:else}
			<div class="flex items-center gap-2 text-xs text-muted-foreground">
				<UserRound aria-hidden class="size-3.5 shrink-0 opacity-60" />
				<span class="truncate">{t('features.chart.noLeader')}</span>
			</div>
		{/if}
	</div>

	<!-- 底部：归属信息（下级数 / 末级标记） -->
	<div class="flex items-center gap-1 text-xs text-muted-foreground">
		<Network aria-hidden class="size-3 shrink-0" />
		<span class="truncate">
			{data.childCount > 0
				? t('features.chart.childCountLine', { count: data.childCount })
				: t('features.chart.leafNode')}
		</span>
	</div>

	<!-- 折叠 / 展开：底部悬浮圆钮；阻止冒泡避免误触节点跳转；z-10 为节点内局部堆叠（非浮层） -->
	{#if data.expandable}
		<Button
			type="button"
			variant="outline"
			size="sm"
			class="nodrag nopan absolute -bottom-3.5 left-1/2 z-10 h-6 min-w-6 -translate-x-1/2 gap-0.5 rounded-full bg-card px-1.5 shadow-sm"
			aria-label={t(
				data.isCollapsed ? 'features.chart.node.expand' : 'features.chart.node.collapse'
			)}
			onclick={(event: MouseEvent) => {
				event.stopPropagation();
				data.onToggle(dept.id);
			}}
			onpointerdown={(event: PointerEvent) => event.stopPropagation()}
		>
			{#if data.isCollapsed}
				<ChevronDown aria-hidden data-icon="inline-start" />
				{#if data.childCount > 0}
					<span class="text-xs tabular-nums">{data.childCount}</span>
				{/if}
			{:else}
				<ChevronUp aria-hidden data-icon="inline-end" />
			{/if}
		</Button>
	{/if}
</Card.Root>
