<script lang="ts">
	import Monitor from '@lucide/svelte/icons/monitor';
	import Moon from '@lucide/svelte/icons/moon';
	import Sun from '@lucide/svelte/icons/sun';
	import WandSparkles from '@lucide/svelte/icons/wand-sparkles';
	import { prefersReducedMotion, supportsViewTransition } from 'theme-switch-animation';
	import { ThemeAnimationDirection, ThemeAnimationType } from 'theme-switch-animation/svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { t } from '#lib/i18n/index.js';
	import { designTheme } from '#lib/stores/design-theme-store.svelte.js';
	import DemoControl from '../demo-control.svelte';
	import DemoSection from '../demo-section.svelte';
	import DemoSegmented from '../demo-segmented.svelte';
	import DemoSlider from '../demo-slider.svelte';
	import DemoStage from '../demo-stage.svelte';
	import PlaygroundPage from '../playground-page.svelte';
	import AlignedTrigger from './aligned-trigger.svelte';
	import AnimationTypeCard from './animation-type-card.svelte';
	import { DEMO_ANIMATION_TYPES, type DemoAnimationType } from './animation-types.js';
	import { themeSwitchAnimationMeta } from './meta.js';
	import { createDemoThemeAnimation, type ReverseMode } from './use-demo-theme-animation.svelte.js';

	const DURATION_RANGE = { min: 200, max: 1500, step: 50 };
	const BLUR_RANGE = { min: 1, max: 10, step: 0.5 };
	/** BLINDS 叶片宽度合法域（库约定 16–200px，越界静默回落默认 72） */
	const SLAT_WIDTH_RANGE = { min: 16, max: 200, step: 2 };
	const SLAT_WIDTH_DEFAULT = 72;
	/** RIPPLE 涟漪波长合法域（库约定 8–60px，越界静默回落默认 18） */
	const WAVE_WIDTH_RANGE = { min: 8, max: 60, step: 1 };
	const WAVE_WIDTH_DEFAULT = 18;
	/** FAN 扇叶数合法域（库约定 4–16 的整数，越界静默回落默认 8；非整数会让末帧扇叶接缝错位） */
	const BLADE_COUNT_RANGE = { min: 4, max: 16, step: 1 };
	const BLADE_COUNT_DEFAULT = 8;

	/** 消费 `direction` 选项的三种属性驱动类型（其余类型传入无效果） */
	const DIRECTION_CONSUMING_TYPES: readonly DemoAnimationType[] = [
		ThemeAnimationType.BLINDS,
		ThemeAnimationType.SCAN,
		ThemeAnimationType.QR_GRID
	];

	/**
	 * 消费 `reverse` 选项的五种类型（0.4.0；`CIRCLE_REVERT` 已并入 `CIRCLE + reverse`）。
	 * 形状族与 BLINDS / SCAN / QR_GRID 有意不接入：反向必须动 `mask-size`，
	 * 会重新引入已修完的蒙版设备像素对齐抖动。
	 */
	const REVERSE_CONSUMING_TYPES: readonly DemoAnimationType[] = [
		ThemeAnimationType.CIRCLE,
		ThemeAnimationType.FAN,
		ThemeAnimationType.RIPPLE,
		ThemeAnimationType.CLOCK_SWEEP,
		ThemeAnimationType.CURTAIN
	];

	/** 「反向揭开」三档的控件取值（映射为库取值见 `toLibraryReverse`）。 */
	const REVERSE_MODES: readonly { id: ReverseMode }[] = [
		{ id: 'off' },
		{ id: 'on' },
		{ id: 'auto' }
	];

	const DIRECTION_PRESETS = [
		ThemeAnimationDirection.LTR,
		ThemeAnimationDirection.RTL,
		ThemeAnimationDirection.TTB,
		ThemeAnimationDirection.BTT
	] as const;

	const EASING_PRESETS = [
		{ id: 'ease-in-out', label: 'ease-in-out' },
		{ id: 'cubic-bezier(0.4, 0, 0.2, 1)', label: 'cubic-bezier' },
		{ id: 'linear', label: 'linear' }
	] as const;

	type EasingId = (typeof EASING_PRESETS)[number]['id'];

	/** `DemoSegmented` 收 `{ id, label }[]`（可变数组），由只读预设映射而来。 */
	const EASING_OPTIONS: { id: EasingId; label: string }[] = EASING_PRESETS.map((preset) => ({
		id: preset.id,
		label: preset.label
	}));

	/** 区块三三个触发点的水平对齐类（下标 + 1 即展示序号）。 */
	const TRIGGER_ALIGNS = ['justify-start', 'justify-center', 'justify-end'] as const;

	let animationType = $state<DemoAnimationType>(ThemeAnimationType.CIRCLE);
	let duration = $state(750);
	let easing = $state<EasingId>('ease-in-out');
	let blurAmount = $state(2);
	let direction = $state<ThemeAnimationDirection>(ThemeAnimationDirection.LTR);
	let slatWidth = $state(SLAT_WIDTH_DEFAULT);
	let waveWidth = $state(WAVE_WIDTH_DEFAULT);
	let bladeCount = $state(BLADE_COUNT_DEFAULT);
	// reverse 默认取 'auto'（切暗扩散、切亮收拢）：保留 0.3.x CIRCLE_REVERT 卡
	// 被移除前的标志性观感；库默认是 false（总是正向）
	let reverse = $state<ReverseMode>('auto');

	/** 方向文案走 i18n 动态映射。 */
	const DIRECTION_OPTIONS = $derived(
		DIRECTION_PRESETS.map((preset) => ({
			id: preset,
			label: t(`features.playground.themeSwitchAnimation.direction.${preset}`)
		}))
	);

	/** 反向揭开三档文案走 i18n 动态映射。 */
	const REVERSE_OPTIONS = $derived(
		REVERSE_MODES.map((mode) => ({
			id: mode.id,
			label: t(`features.playground.themeSwitchAnimation.reverse.${mode.id}`)
		}))
	);

	/** 区块二专属实例：以当前参数触发一次切换 */
	const {
		status: paramsStatus,
		trigger: paramsTrigger,
		toggle: toggleParams
	} = createDemoThemeAnimation<HTMLDivElement>(() => ({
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

	const isDark = $derived(designTheme.resolvedTheme === 'dark');

	// 区块四：能力探测只在客户端执行
	let env = $state<{ reduced: boolean; supported: boolean } | null>(null);

	$effect(() => {
		if (typeof window === 'undefined' || typeof document === 'undefined') return;

		env = {
			reduced: prefersReducedMotion(window),
			supported: supportsViewTransition(document)
		};
	});
</script>

{#snippet paramsControls()}
	<DemoControl label={t('features.playground.common.duration')}>
		<DemoSlider
			formatOptions={{ style: 'unit', unit: 'millisecond' }}
			label={t('features.playground.common.duration')}
			maxValue={DURATION_RANGE.max}
			minValue={DURATION_RANGE.min}
			step={DURATION_RANGE.step}
			value={duration}
			onChange={(next: number) => (duration = next)}
		/>
	</DemoControl>
	<DemoControl label={t('features.playground.themeSwitchAnimation.easing')}>
		<DemoSegmented
			label={t('features.playground.themeSwitchAnimation.easing')}
			options={EASING_OPTIONS}
			value={easing}
			onChange={(next: EasingId) => (easing = next)}
		/>
	</DemoControl>
	{#if animationType === ThemeAnimationType.CIRCLE_BLUR}
		<DemoControl label={t('features.playground.themeSwitchAnimation.blurAmount')}>
			<DemoSlider
				label={t('features.playground.themeSwitchAnimation.blurAmount')}
				maxValue={BLUR_RANGE.max}
				minValue={BLUR_RANGE.min}
				step={BLUR_RANGE.step}
				value={blurAmount}
				onChange={(next: number) => (blurAmount = next)}
			/>
		</DemoControl>
	{/if}
	{#if DIRECTION_CONSUMING_TYPES.includes(animationType)}
		<DemoControl label={t('features.playground.themeSwitchAnimation.direction')}>
			<DemoSegmented
				label={t('features.playground.themeSwitchAnimation.direction')}
				options={DIRECTION_OPTIONS}
				value={direction}
				onChange={(next: ThemeAnimationDirection) => (direction = next)}
			/>
		</DemoControl>
	{/if}
	{#if animationType === ThemeAnimationType.BLINDS}
		<DemoControl label={t('features.playground.themeSwitchAnimation.slatWidth')}>
			<!-- 像素值不传 formatOptions：Intl 单位无 "pixel"，传入会抛 RangeError -->
			<DemoSlider
				label={t('features.playground.themeSwitchAnimation.slatWidth')}
				maxValue={SLAT_WIDTH_RANGE.max}
				minValue={SLAT_WIDTH_RANGE.min}
				step={SLAT_WIDTH_RANGE.step}
				value={slatWidth}
				onChange={(next: number) => (slatWidth = next)}
			/>
		</DemoControl>
	{/if}
	{#if animationType === ThemeAnimationType.RIPPLE}
		<DemoControl label={t('features.playground.themeSwitchAnimation.waveWidth')}>
			<DemoSlider
				label={t('features.playground.themeSwitchAnimation.waveWidth')}
				maxValue={WAVE_WIDTH_RANGE.max}
				minValue={WAVE_WIDTH_RANGE.min}
				step={WAVE_WIDTH_RANGE.step}
				value={waveWidth}
				onChange={(next: number) => (waveWidth = next)}
			/>
		</DemoControl>
	{/if}
	{#if animationType === ThemeAnimationType.FAN}
		<DemoControl label={t('features.playground.themeSwitchAnimation.bladeCount')}>
			<DemoSlider
				label={t('features.playground.themeSwitchAnimation.bladeCount')}
				maxValue={BLADE_COUNT_RANGE.max}
				minValue={BLADE_COUNT_RANGE.min}
				step={BLADE_COUNT_RANGE.step}
				value={bladeCount}
				onChange={(next: number) => (bladeCount = next)}
			/>
		</DemoControl>
	{/if}
	{#if REVERSE_CONSUMING_TYPES.includes(animationType)}
		<DemoControl label={t('features.playground.themeSwitchAnimation.reverse')}>
			<DemoSegmented
				label={t('features.playground.themeSwitchAnimation.reverse')}
				options={REVERSE_OPTIONS}
				value={reverse}
				onChange={(next: ReverseMode) => (reverse = next)}
			/>
		</DemoControl>
	{/if}
{/snippet}

{#snippet envControls()}
	<Button size="sm" variant="secondary" onclick={() => designTheme.applyThemeModeInstant('system')}>
		<Monitor data-icon="inline-start" />
		{t('features.playground.themeSwitchAnimation.resetToSystem')}
	</Button>
{/snippet}

<PlaygroundPage meta={themeSwitchAnimationMeta}>
	<!-- 区块一：15 种动画类型，逐类型点击体验（圆钮即扩散圆心，网格不同位置即不同起点） -->
	<DemoSection
		title={t('features.playground.themeSwitchAnimation.gridTitle')}
		description={t('features.playground.themeSwitchAnimation.gridDescription')}
	>
		<div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
			{#each DEMO_ANIMATION_TYPES as item, index (item.type)}
				<AnimationTypeCard
					type={item.type}
					hintKey={item.hintKey}
					icon={item.icon}
					{index}
					{blurAmount}
					{bladeCount}
					{direction}
					{duration}
					{easing}
					{reverse}
					{slatWidth}
					{waveWidth}
				/>
			{/each}
		</div>
	</DemoSection>

	<!-- 区块二：选中一种动画并调节时长 / 缓动 / 模糊强度 / 方向 / 叶宽等，再以该参数触发一次切换 -->
	<DemoSection
		title={t('features.playground.themeSwitchAnimation.paramsTitle')}
		description={t('features.playground.themeSwitchAnimation.paramsDescription')}
		controls={paramsControls}
	>
		<div class="flex flex-col gap-4">
			<div class="flex flex-col gap-1.5">
				<span class="text-xs text-muted-foreground">
					{t('features.playground.themeSwitchAnimation.animationType')}
				</span>
				<div class="flex flex-wrap gap-2">
					{#each DEMO_ANIMATION_TYPES as item (item.type)}
						<Button
							size="sm"
							variant={item.type === animationType ? 'default' : 'outline'}
							class="font-mono text-xs"
							aria-label={item.type}
							onclick={() => (animationType = item.type)}
						>
							{item.type}
						</Button>
					{/each}
				</div>
			</div>
			<div class="flex">
				<div use:paramsTrigger>
					<Button variant="secondary" disabled={paramsStatus.animating} onclick={toggleParams}>
						<WandSparkles data-icon="inline-start" />
						{t('features.playground.themeSwitchAnimation.triggerLabel')}
					</Button>
				</div>
			</div>
		</div>
	</DemoSection>

	<!-- 区块三：同一动画类型、三个水平位置不同的触发点，验证圆心跟随触发元素中心 -->
	<DemoSection
		title={t('features.playground.themeSwitchAnimation.pointTitle')}
		description={t('features.playground.themeSwitchAnimation.pointDescription')}
	>
		<DemoStage class="flex-col items-stretch justify-between gap-6">
			{#each TRIGGER_ALIGNS as align, position (align)}
				<AlignedTrigger
					{align}
					index={position + 1}
					{animationType}
					{blurAmount}
					{bladeCount}
					{direction}
					{duration}
					{easing}
					{reverse}
					{slatWidth}
					{waveWidth}
				/>
			{/each}
		</DemoStage>
	</DemoSection>

	<!-- 区块四：运行环境与降级行为，以及「回到跟随系统」的收尾入口 -->
	<DemoSection
		title={t('features.playground.themeSwitchAnimation.envTitle')}
		description={t('features.playground.themeSwitchAnimation.envDescription')}
		controls={envControls}
	>
		<div class="flex flex-wrap items-center gap-3 text-xs">
			<span class="flex items-center gap-1.5 rounded-full border border-border px-3 py-1">
				<span
					class={env?.supported
						? 'size-2 rounded-full bg-success'
						: 'size-2 rounded-full bg-destructive'}
				></span>
				{t(
					env?.supported
						? 'features.playground.themeSwitchAnimation.supported'
						: 'features.playground.themeSwitchAnimation.unsupported'
				)}
			</span>
			<span class="flex items-center gap-1.5 rounded-full border border-border px-3 py-1">
				<span
					class={env?.reduced
						? 'size-2 rounded-full bg-warning'
						: 'size-2 rounded-full bg-muted-foreground/40'}
				></span>
				{t(
					env?.reduced
						? 'features.playground.themeSwitchAnimation.reduceMotion'
						: 'features.playground.themeSwitchAnimation.reduceMotionOff'
				)}
			</span>
			<span class="flex items-center gap-1.5 rounded-full border border-border px-3 py-1">
				{#if isDark}
					<Moon class="size-3.5" />
				{:else}
					<Sun class="size-3.5" />
				{/if}
				{t(
					isDark
						? 'features.playground.themeSwitchAnimation.currentTheme.dark'
						: 'features.playground.themeSwitchAnimation.currentTheme.light'
				)}
			</span>
		</div>
		<p class="text-xs text-muted-foreground">
			{t('features.playground.themeSwitchAnimation.fallbackNote')}
		</p>
	</DemoSection>
</PlaygroundPage>
