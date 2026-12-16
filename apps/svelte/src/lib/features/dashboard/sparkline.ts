import type { StatsSeriesPoint } from '#lib/api-types.js';

/** sparkline 内部坐标系高度（viewBox 单位；与归一化取值范围配套） */
const SPARK_HEIGHT = 40;
const SPARK_WIDTH = 100;

/** 7 点序列点坐标（y 轴按 min/max 归一，max=min 时拉平中线） */
export function seriesPoints(series: StatsSeriesPoint[]): { x: number; y: number }[] {
	const values = series.map((point) => point.count);
	const max = Math.max(...values);
	const min = Math.min(...values);
	const span = max - min || 1;
	const stepX = values.length > 1 ? SPARK_WIDTH / (values.length - 1) : SPARK_WIDTH;

	return values.map((value, index) => ({
		x: index * stepX,
		y: SPARK_HEIGHT - 2 - ((value - min) / span) * (SPARK_HEIGHT - 4)
	}));
}

/** Catmull-Rom → 三次贝塞尔平滑折线（相邻点切手中点控制，视觉光滑无过冲） */
export function smoothLinePath(points: { x: number; y: number }[]): string {
	if (points.length < 2) return '';
	const at = (i: number) => points[Math.min(Math.max(i, 0), points.length - 1)];
	let d = `M${points[0].x.toFixed(2)},${points[0].y.toFixed(2)}`;

	for (let i = 0; i < points.length - 1; i++) {
		const p0 = at(i - 1);
		const p1 = at(i);
		const p2 = at(i + 1);
		const p3 = at(i + 2);
		const c1x = p1.x + (p2.x - p0.x) / 6;
		const c1y = p1.y + (p2.y - p0.y) / 6;
		const c2x = p2.x - (p3.x - p1.x) / 6;
		const c2y = p2.y - (p3.y - p1.y) / 6;

		d += ` C${c1x.toFixed(2)},${c1y.toFixed(2)} ${c2x.toFixed(2)},${c2y.toFixed(2)} ${p2.x.toFixed(2)},${p2.y.toFixed(2)}`;
	}

	return d;
}

/** 环形面积路径（折线闭合到基线） */
export function sparkAreaPath(linePath: string): string {
	if (!linePath) return '';

	return `${linePath} L${SPARK_WIDTH},${SPARK_HEIGHT} L0,${SPARK_HEIGHT} Z`;
}
