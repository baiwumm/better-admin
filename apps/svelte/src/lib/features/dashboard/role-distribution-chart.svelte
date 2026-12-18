<script lang="ts">
	import type { StatsRoleSlice } from '#lib/api-types.js';
	import { VisDonut, VisSingleContainer, VisTooltip } from '@unovis/svelte';
	import { Donut } from '@unovis/ts';
	import { t } from '#lib/i18n/index.js';

	/**
	 * 角色占比环形图（对齐 React 端 RoleDistributionChart，plan §4.2 副图 1）：
	 * Unovis Donut + 品牌色相轮转分类色图例（全部由 --primary 派生，不新增色值）。
	 * 圆心显示成员总数（Donut 内置 centralLabel / centralSubLabel）。
	 *
	 * 以动态 import 经父页面懒加载分包。
	 */
	let { slices }: { slices: StatsRoleSlice[] } = $props();

	/**
	 * 分类色标度：以 --primary 为锚做色相轮转，明度沿用品牌值、彩度统一取品牌彩度
	 * 的 0.72 倍（六段循环）。固定 L/C 的色相轮转在明暗两主题下感知距离一致，
	 * 且每个颜色仍是品牌色本身（oklch 相对色彩语法），未新增任何色值（AGENTS §7.3）。
	 */
	const SLICE_HUE_OFFSETS = [0, 42, -42, 84, -84, 126];

	/** 第 i 个扇区填充色：仅改色相与彩度，明度与品牌色一致 */
	function sliceFill(i: number): string {
		const offset = SLICE_HUE_OFFSETS[i % SLICE_HUE_OFFSETS.length];
		const sign = offset < 0 ? '-' : '+';

		return `oklch(from var(--primary) l calc(c * 0.72) calc(h ${sign} ${Math.abs(offset)}))`;
	}

	type ChartSlice = StatsRoleSlice & { fill: string };

	const data = $derived<ChartSlice[]>(
		slices.map((slice, index) => ({ ...slice, fill: sliceFill(index) }))
	);
	const total = $derived(slices.reduce((sum, slice) => sum + slice.count, 0));

	const valueAccessor = (slice: ChartSlice) => slice.count;
	const colorAccessor = (slice: ChartSlice) => slice.fill;

	/**
	 * 扇区 Tooltip：以 DOM 节点构造（textContent 写入数据，避免拼 HTML）。
	 * Unovis 把原始数据点绑定在扇区节点上（d3 pie 的 arc datum 即扇区对象本身）。
	 */
	function sliceTooltip(datum: unknown): HTMLElement {
		// Unovis 的 Donut 扇区绑定的是 d3 PieArcDatum 包装对象：原始切片在 .data（与 Vue 端同坑）
		const raw = datum as { data?: ChartSlice };
		const entry = (raw.data ?? datum) as ChartSlice;
		const wrapper = document.createElement('div');
		wrapper.className = 'flex flex-col gap-0.5';
		const name = document.createElement('span');
		name.className = 'text-xs text-muted-foreground';
		name.textContent = entry.roleName;
		const count = document.createElement('span');
		count.className = 'text-xs font-semibold tabular-nums';
		count.textContent = `${t('features.dashboard.chart.members')}：${entry.count}`;
		wrapper.append(name, count);

		return wrapper;
	}
</script>

<div class="flex h-full min-h-0 flex-col gap-3">
	<VisSingleContainer {data} class="dashboard-donut h-56 w-full" duration={300}>
		<VisDonut
			value={valueAccessor}
			color={colorAccessor}
			arcWidth={22}
			padAngle={0.03}
			centralLabel={String(total)}
			centralSubLabel={t('features.dashboard.chart.totalMembers')}
		/>
		<VisTooltip
			className="dashboard-chart-tooltip"
			triggers={{ [Donut.selectors.segment]: sliceTooltip }}
		/>
	</VisSingleContainer>

	<ul class="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5">
		{#each data as entry (entry.roleCode)}
			<li class="flex items-center gap-1.5 text-xs">
				<span
					aria-hidden="true"
					class="size-2.5 shrink-0 rounded-full"
					style="background: {entry.fill}"
				></span>
				<span class="whitespace-nowrap text-foreground">{entry.roleName}</span>
				<span class="shrink-0 text-xs text-muted-foreground tabular-nums">{entry.count}</span>
			</li>
		{/each}
	</ul>
</div>
