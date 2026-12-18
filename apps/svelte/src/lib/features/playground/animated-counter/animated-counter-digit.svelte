<script lang="ts">
	import { untrack } from 'svelte';
	import { animate } from 'motion';
	import { FADE, FACES, LINE, mod } from './animated-counter-utils.js';

	/**
	 * 单个数字滚轮列（对齐 React 端 motion 滚轮算法，移植自 rare-ui MIT）：
	 * 位置连续值经 motion spring 驱动，渲染时对 10 取 mod，11 面轮（0-9 + 尾 0）无缝回绕。
	 */
	let {
		digit,
		from,
		dir,
		duration,
		reduced
	}: {
		digit: number;
		/** 挂载时的起始面；后出现的列从 0 滚入 */
		from: number;
		/** 变化方向：1 递增 / -1 递减（反向时滚轮绕远路） */
		dir: number;
		/** 滚动时长（秒） */
		duration: number;
		reduced: boolean;
	} = $props();

	// 尾随 0 让 9 → 0 的回绕落在相同的面上
	const WHEEL = [...FACES, 0];

	let rendered = $state(untrack(() => from));
	let goal = untrack(() => from);
	let heading = untrack(() => dir);

	$effect(() => {
		heading = dir;
	});

	$effect(() => {
		const target = digit;
		const pace = duration;
		const instant = reduced;

		if (instant) {
			goal = target;
			rendered = target;

			return;
		}

		// 只在目标面变化时重新瞄准；反向时按方向绕远路
		if (mod(goal, 10) !== target) {
			const at = untrack(() => rendered);

			goal = untrack(() => heading) < 0 ? at - mod(at - target, 10) : at + mod(target - at, 10);
		}

		const start = untrack(() => rendered);

		if (start === goal) return;

		const controls = animate(start, goal, {
			type: 'spring',
			visualDuration: pace,
			bounce: 0.18,
			onUpdate: (value) => {
				rendered = value;
			}
		});

		return () => controls.stop();
	});

	const columnStyle = `height: ${LINE}em; line-height: ${LINE}; mask-image: ${FADE}; -webkit-mask-image: ${FADE};`;
	const faceStyle = `height: ${LINE}em;`;
	const y = $derived(`${(-mod(rendered, 10) * 100) / WHEEL.length}%`);
</script>

<span
	class="relative inline-grid overflow-hidden"
	data-slot="animated-counter-digit"
	style={columnStyle}
>
	<!-- 最宽面占位：无等宽数字的字体也能稳定列宽 -->
	{#each FACES as face (face)}
		<span aria-hidden="true" class="invisible [grid-area:1/1]">{face}</span>
	{/each}
	<span
		class="absolute inset-x-0 top-0 will-change-transform"
		style={`transform: translateY(${y});`}
	>
		{#each WHEEL as face, index (index)}
			<span class="flex items-center justify-center" style={faceStyle}>{face}</span>
		{/each}
	</span>
</span>
