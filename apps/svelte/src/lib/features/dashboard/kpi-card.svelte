<script lang="ts">
	import type { Component } from 'svelte';
	import type { StatsSeriesPoint } from '#lib/api-types.js';
	import NumberFlow from '@number-flow/svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { cn } from '#lib/utils.js';
	import { seriesPoints, smoothLinePath, sparkAreaPath } from './sparkline.js';

	/**
	 * KPI 统计卡（对齐 React 端 KpiCard，plan §4.1 视觉语言 1）：
	 * Card.Header = 左上角图标徽标 + 标题（左）+ 状态 Badge（右）；
	 * Card.Content = 大号数字（NumberFlow 滚动）+ 底部通栏迷你 sparkline
	 * （内联 SVG + Catmull-Rom 平滑曲线，不依赖图表库异步 chunk）。
	 *
	 * sparkline 用 preserveAspectRatio="none" 铺满卡宽，描边必须带
	 * vector-effect="non-scaling-stroke"，否则非等比缩放会让线宽随方向变化。
	 *
	 * 注意：shadcn-svelte 的 Card.Header 基类是 grid，横排必须显式加 `flex`
	 * （只写 flex-row 不改变 display；React 端 HeroUI Card.Header 基类已是 flex）。
	 */
	type KpiBadgeTone = 'up' | 'down' | 'accent' | 'neutral';

	let {
		label,
		value,
		icon: Icon,
		badge,
		badgeTone = 'neutral',
		series
	}: {
		label: string;
		value: number;
		/** 左上角图标徽标（主色 10% 底 + 主色图标） */
		icon: Component<{ class?: string }>;
		/** 状态文案（环比 / 今日增量等；缺省不展示） */
		badge?: string;
		/** badge 色调（up=涨 / down=跌 / accent=主色 / neutral=中性） */
		badgeTone?: KpiBadgeTone;
		/** 近 7 日序列（底部迷你折线数据；缺省时数字在内容区垂直对齐） */
		series?: StatsSeriesPoint[];
	} = $props();

	const uid = $props.id();
	const gradientId = `kpi-spark-${uid}`;

	const points = $derived(series ? seriesPoints(series) : null);
	const linePath = $derived(points ? smoothLinePath(points) : '');
	const areaPath = $derived(sparkAreaPath(linePath));

	// badge 色调 → shadcn Badge variant（语义 token，不硬编码色值）
	const BADGE_TONE_VARIANT: Record<
		KpiBadgeTone,
		'default' | 'secondary' | 'destructive' | 'outline'
	> = {
		up: 'secondary',
		down: 'destructive',
		accent: 'default',
		neutral: 'outline'
	};
</script>

<Card.Root class="dashboard-card">
	<Card.Header class="flex flex-row items-center gap-2.5">
		<span
			aria-hidden="true"
			class="grid size-8 shrink-0 place-items-center rounded-xl bg-primary/10 text-primary"
		>
			<Icon class="size-4" />
		</span>
		<Card.Title class="min-w-0 flex-1 truncate text-sm font-normal text-muted-foreground">
			{label}
		</Card.Title>
		{#if badge}
			<Badge variant={BADGE_TONE_VARIANT[badgeTone]}>{badge}</Badge>
		{/if}
	</Card.Header>
	<!--
		数字一律顶部对齐：四卡同排时大数字必须共用一条基线，
		无 sparkline 的卡（组织规模）宁可留底部空白也不要把数字推低。
	-->
	<Card.Content class="gap-2">
		<NumberFlow class="text-3xl font-semibold text-foreground tabular-nums" {value} />
		{#if linePath}
			<svg
				aria-hidden="true"
				class={cn('mt-auto h-8 w-full')}
				preserveAspectRatio="none"
				viewBox="0 0 100 40"
			>
				<defs>
					<linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
						<stop offset="0%" stop-color="var(--primary)" stop-opacity="0.25" />
						<stop offset="100%" stop-color="var(--primary)" stop-opacity="0" />
					</linearGradient>
				</defs>
				<path d={areaPath} fill="url(#{gradientId})" />
				<path
					d={linePath}
					fill="none"
					stroke="var(--primary)"
					stroke-linecap="round"
					stroke-width="1.5"
					vector-effect="non-scaling-stroke"
				/>
			</svg>
		{/if}
	</Card.Content>
</Card.Root>
