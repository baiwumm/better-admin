<script lang="ts">
	import Moon from '@lucide/svelte/icons/moon';
	import Sun from '@lucide/svelte/icons/sun';
	import type { Component } from 'svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { t } from '#lib/i18n/index.js';
	import { designTheme } from '#lib/stores/design-theme-store.svelte.js';
	import { DEMO_ACCENTS } from '../demo-palette.js';
	import type { DemoAnimationType } from './animation-types.js';
	import { createDemoThemeAnimation, type ReverseMode } from './use-demo-theme-animation.svelte.js';
	import type { ThemeAnimationDirection } from 'theme-switch-animation/svelte';

	/**
	 * 单张动画类型卡：左侧形状示意图标 + 中间类型名与提示 + 右侧圆形触发按钮。
	 *
	 * 卡片本身**不是**触发点——只有右侧圆钮可点（避免整卡误触，也让「扩散圆心」在视觉上
	 * 指向一个明确的圆）。每张卡各自持有一个 `createThemeAnimation` 实例（组件即实例边界）。
	 */
	let {
		type,
		hintKey,
		icon: Icon,
		index,
		duration,
		easing,
		blurAmount,
		direction,
		slatWidth,
		waveWidth,
		bladeCount,
		reverse
	}: {
		type: DemoAnimationType;
		hintKey: string;
		/** Lucide 图标组件 */
		icon: Component<{ class?: string }>;
		index: number;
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
		animationType: type,
		blurAmount,
		bladeCount,
		direction,
		duration,
		easing,
		reverse,
		slatWidth,
		waveWidth
	}));

	// 强调色按数组下标循环取演示色板：色板是演示参数值（见 demo-palette.ts 注释），
	// 卡片结构与交互一律走项目 Design Token，不引入第二套视觉变量。
	const accent = $derived(DEMO_ACCENTS[index % DEMO_ACCENTS.length]);
	const isDark = $derived(designTheme.resolvedTheme === 'dark');
	const actionLabel = $derived(
		t(
			isDark
				? 'features.playground.themeSwitchAnimation.switchToLight'
				: 'features.playground.themeSwitchAnimation.switchToDark'
		)
	);
</script>

<div class="flex items-center gap-3 rounded-2xl border border-border bg-card/40 p-3">
	<span
		class="grid size-10 shrink-0 place-items-center rounded-xl"
		style={`background-image: linear-gradient(135deg, ${accent}33, ${accent}12); color: ${accent};`}
	>
		<Icon class="size-5" />
	</span>

	<div class="flex min-w-0 flex-1 flex-col gap-0.5">
		<!-- 类型名是技术专名，保留英文不译；提示文案走 i18n -->
		<span class="font-mono text-xs font-medium">{type}</span>
		<span class="text-xs leading-snug text-muted-foreground">{t(hintKey)}</span>
	</div>

	<!--
		渐变描边圆钮：外层 p-px 只留 1px 渐变环，内层按钮以 bg-card 实心底遮出圆面。
		ref 挂外层：与按钮同心、尺寸仅差 1px 环，库取该元素 rect 中心即按钮圆心，
		不依赖 Button 的 ref 透传实现。
	-->
	<div
		use:trigger
		class="shrink-0 rounded-full p-px"
		style={`background-image: linear-gradient(135deg, ${accent}e6, ${accent}4d);`}
	>
		<Button
			size="icon-lg"
			variant="ghost"
			class="size-10 rounded-full bg-card p-0 text-foreground shadow-sm hover:shadow-md"
			aria-label={`${type} · ${actionLabel}`}
			disabled={status.animating}
			onclick={toggle}
		>
			{#if isDark}
				<Moon class="size-4" />
			{:else}
				<Sun class="size-4" />
			{/if}
		</Button>
	</div>
</div>
