/**
 * 全局进度条状态机（Svelte 5 runes 响应式状态驱动）。
 *
 * 与 React 端 progress.ts 同口径：
 * - 展示态 = 「飞行中业务请求数 > 0」或「路由切换过渡未结束」，任一活跃即展示；
 * - 并发安全（引用计数），所有退出路径成对释放；
 * - 路由切换过渡持续到新页面渲染完成（rAF + 短延迟）。
 */
export const progressState = $state({ active: false });

/** 飞行中的业务请求数（api-client progressStart/Stop 引用计数） */
let pendingCount = 0;
/** 路由切换过渡是否未结束 */
let routePending = false;

let routeRafId: number | null = null;
let routeEndTimerId: ReturnType<typeof setTimeout> | null = null;

/** 路由过渡收尾延迟：等新页面完成渲染 */
const ROUTE_SETTLE_DELAY_MS = 50;

function sync() {
	const next = pendingCount > 0 || routePending;

	if (next !== progressState.active) {
		progressState.active = next;
	}
}

/** 业务请求开始（api-client 调用；引用计数，并发安全）。 */
export function progressStart() {
	pendingCount++;
	sync();
}

/** 业务请求结束（api-client 调用；最后一个请求结束才停进度条）。 */
export function progressStop() {
	pendingCount = Math.max(0, pendingCount - 1);
	sync();
}

/** 路由切换过渡开始（布局路由变化时调用）。 */
export function progressRouteBegin() {
	if (routeRafId !== null) {
		cancelAnimationFrame(routeRafId);
		routeRafId = null;
	}

	if (routeEndTimerId !== null) {
		clearTimeout(routeEndTimerId);
		routeEndTimerId = null;
	}

	routePending = true;
	sync();

	routeRafId = requestAnimationFrame(() => {
		routeRafId = null;
		routeEndTimerId = setTimeout(() => {
			routeEndTimerId = null;
			routePending = false;
			sync();
		}, ROUTE_SETTLE_DELAY_MS);
	});
}
