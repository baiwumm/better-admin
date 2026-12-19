/**
 * 演示组件「运行中」信号：挂载可见时为 true，切到后台标签（KeepAlive 隐藏）或滚出视口时为 false。
 * 定时器 / RAF 以 `demo.state.active` 作为启动条件，避免后台保活页面继续烧帧。
 */
export type DemoActiveNode = Pick<HTMLElement, 'getClientRects' | 'offsetParent'>;

/** 可见性判定（纯函数，供单测）：隐藏页 `display:none` 时 rects 为空、offsetParent 为 null。 */
export function isDemoElementActive(node: DemoActiveNode): boolean {
	return node.getClientRects().length > 0 && node.offsetParent !== null;
}

export function createDemoActive() {
	const state = $state({ active: false });

	function action(node: HTMLElement) {
		let intersection: IntersectionObserver | null = null;
		let mutation: MutationObserver | null = null;

		const update = () => {
			state.active = isDemoElementActive(node);
		};

		update();

		if (typeof IntersectionObserver === 'function') {
			intersection = new IntersectionObserver(([entry]) => {
				state.active = entry.isIntersecting && node.getClientRects().length > 0;
			});
			intersection.observe(node);
		}

		const pane = node.closest('[data-keepalive-path]');

		if (pane) {
			mutation = new MutationObserver(update);
			mutation.observe(pane, {
				attributes: true,
				attributeFilter: ['class', 'aria-hidden', 'hidden']
			});
		}

		return {
			destroy() {
				intersection?.disconnect();
				mutation?.disconnect();
			}
		};
	}

	return { state, action };
}
