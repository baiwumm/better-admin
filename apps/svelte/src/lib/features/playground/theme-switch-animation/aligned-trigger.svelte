<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';
	import type { DemoAnimationType } from './animation-types.js';
	import { createDemoThemeAnimation, type ReverseMode } from './use-demo-theme-animation.svelte.js';
	import type { ThemeAnimationDirection } from 'theme-switch-animation/svelte';

	/**
	 * 区块三的一个触发点：同一动画类型、水平位置不同，验证「扩散圆心跟随触发元素中心」。
	 * 每个触发点各自持有一个 `createThemeAnimation` 实例。
	 */
	let {
		align,
		index,
		animationType,
		duration,
		easing,
		blurAmount,
		direction,
		slatWidth,
		waveWidth,
		bladeCount,
		reverse
	}: {
		/** 水平对齐类（justify-start / justify-center / justify-end） */
		align: string;
		/** 展示序号（从 1 开始） */
		index: number;
		animationType: DemoAnimationType;
		duration: number;
		easing: string;
		blurAmount: number;
		/** 扫描方向，仅 BLINDS / SCAN / QR_GRID 消费 */
		direction: ThemeAnimationDirection;
		/** 百叶窗叶片宽度 px，仅 BLINDS 消费 */
		slatWidth: number;
		/** 涟漪波长 px，仅 RIPPLE 消费 */
		waveWidth: number;
		/** 扇叶数，仅 FAN 消费 */
		bladeCount: number;
		/** 反向揭开三档，仅 CIRCLE / FAN / RIPPLE / CLOCK_SWEEP / CURTAIN 消费 */
		reverse: ReverseMode;
	} = $props();

	const { status, trigger, toggle } = createDemoThemeAnimation<HTMLDivElement>(() => ({
		animationType,
		blurAmount,
		bladeCount,
		direction,
		duration,
		easing,
		reverse,
		slatWidth,
		waveWidth
	}));
</script>

<div class={cn('flex', align)}>
	<div use:trigger>
		<Button variant="secondary" size="sm" disabled={status.animating} onclick={toggle}>
			{t('features.playground.themeSwitchAnimation.pointLabel', { index })}
		</Button>
	</div>
</div>
