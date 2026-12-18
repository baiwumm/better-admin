<script lang="ts">
	import type { StatsSeriesPoint } from '#lib/api-types.js';
	import { VisArea, VisAxis, VisCrosshair, VisTooltip, VisXYContainer } from '@unovis/svelte';
	import { t } from '#lib/i18n/index.js';

	/**
	 * 登录趋势主图表（对齐 React 端 LoginTrendChart，plan §4.1 视觉语言 2）：
	 * Unovis Area（主色渐变填充由 CSS 变量 --primary 派生 + monotoneX 平滑曲线 +
	 * 弱网格 + 跟随指针的毛玻璃 Tooltip）。
	 *
	 * 以动态 import 经父页面懒加载分包（@unovis 不进首屏 chunk）。
	 */
	let { series }: { series: StatsSeriesPoint[] } = $props();

	const xAccessor = (_datum: StatsSeriesPoint, index: number) => index;
	const yAccessor = (datum: StatsSeriesPoint) => datum.count;

	/** X 轴刻度回显序列日期（数据点为等距序号，不直接暴露序号） */
	function tickFormat(tick: number | Date): string {
		const index = Math.round(Number(tick));

		return series[index]?.date ?? '';
	}

	/**
	 * Tooltip 模板：以 DOM 节点构造（textContent 写入数据，避免把外部字符串拼进 HTML）。
	 * 样式由 VisTooltip className 挂载的 .dashboard-chart-tooltip 统一提供。
	 */
	function tooltipTemplate(datum: StatsSeriesPoint): HTMLElement {
		const wrapper = document.createElement('div');
		wrapper.className = 'flex flex-col gap-0.5';
		const date = document.createElement('span');
		date.className = 'text-xs text-muted-foreground';
		date.textContent = datum.date;
		const value = document.createElement('span');
		value.className = 'text-xs font-semibold tabular-nums';
		value.textContent = `${t('features.dashboard.chart.logins')}：${datum.count}`;
		wrapper.append(date, value);

		return wrapper;
	}
</script>

<div class="dashboard-trend-glow h-full min-h-56 w-full flex-1 overflow-hidden rounded-xl">
	<VisXYContainer
		data={series}
		class="dashboard-trend-chart h-72 w-full"
		margin={{ top: 12, right: 12, left: 0, bottom: 0 }}
		yDomainMinConstraint={[0, undefined]}
		duration={300}
	>
		<VisArea
			x={xAccessor}
			y={yAccessor}
			color="var(--primary)"
			opacity={0.16}
			line
			lineColor="var(--primary)"
			lineWidth={2}
			curveType="monotoneX"
		/>
		<VisAxis
			type="x"
			{tickFormat}
			tickLine={false}
			domainLine={false}
			gridLine={false}
			numTicks={6}
			tickPadding={10}
			tickTextFontSize="11px"
		/>
		<VisAxis
			type="y"
			tickLine={false}
			domainLine={false}
			gridLine
			numTicks={4}
			tickPadding={10}
			tickTextFontSize="11px"
			tickFormat={(tick: number | Date) => String(Math.round(Number(tick)))}
		/>
		<VisCrosshair x={xAccessor} y={yAccessor} color="var(--border)" template={tooltipTemplate} />
		<VisTooltip className="dashboard-chart-tooltip" />
	</VisXYContainer>
</div>
