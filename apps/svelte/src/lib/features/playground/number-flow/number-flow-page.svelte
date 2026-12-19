<script lang="ts">
	import NumberFlow, { NumberFlowGroup } from '@number-flow/svelte';
	import Minus from '@lucide/svelte/icons/minus';
	import Pause from '@lucide/svelte/icons/pause';
	import Play from '@lucide/svelte/icons/play';
	import Plus from '@lucide/svelte/icons/plus';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Shuffle from '@lucide/svelte/icons/shuffle';
	import { Button } from '#lib/components/ui/button/index.js';
	import DemoControl from '../demo-control.svelte';
	import DemoSection from '../demo-section.svelte';
	import DemoSlider from '../demo-slider.svelte';
	import DemoStage from '../demo-stage.svelte';
	import PlaygroundPage from '../playground-page.svelte';
	import { createDemoActive } from '../demo-active.svelte.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { numberFlowMeta } from './meta.js';

	const LIVE_INTERVAL_MS = 1500;
	const COUNTDOWN_SECONDS = 90;
	const STEPPER_MIN = 0;
	const STEPPER_MAX = 999_999;
	const LIVE_INITIAL = 1_284;
	const STEPPER_INITIAL = 1_250;

	// 保活隐藏页暂停：实时数字 / 倒计时只在页面可见时推进，恢复时继续走。
	const demo = createDemoActive();

	/** 有界随机游走：模拟在线人数等实时指标的自然波动。 */
	function nextLiveValue(current: number) {
		const delta = Math.round((Math.random() - 0.45) * 60);

		return Math.max(120, Math.min(9_999, current + delta));
	}

	// 实时数字
	let liveRunning = $state(true);
	let liveValue = $state(LIVE_INITIAL);

	$effect(() => {
		if (!liveRunning || !demo.state.active) return;

		const timer = setInterval(() => {
			liveValue = nextLiveValue(liveValue);
		}, LIVE_INTERVAL_MS);

		return () => clearInterval(timer);
	});

	// 倒计时
	let seconds = $state(COUNTDOWN_SECONDS);
	let countdownRunning = $state(false);
	const countdownActive = $derived(countdownRunning && seconds > 0);

	$effect(() => {
		if (!countdownActive || !demo.state.active) return;

		const timer = setTimeout(() => {
			seconds -= 1;
		}, 1000);

		return () => clearTimeout(timer);
	});

	const minutes = $derived(Math.floor(seconds / 60));
	const remainder = $derived(seconds % 60);

	// 计数输入
	let stepperValue = $state(STEPPER_INITIAL);

	function adjust(delta: number) {
		stepperValue = Math.max(STEPPER_MIN, Math.min(STEPPER_MAX, stepperValue + delta));
	}

	// 滑块联动
	let percent = $state(42);
</script>

{#snippet countdownControls()}
	<Button
		size="sm"
		variant="secondary"
		disabled={seconds === 0}
		onclick={() => (countdownRunning = !countdownRunning)}
	>
		{#if countdownActive}
			<Pause data-icon="inline-start" />
		{:else}
			<Play data-icon="inline-start" />
		{/if}
		{countdownActive
			? t('features.playground.common.pause')
			: t('features.playground.common.start')}
	</Button>
	<Button
		size="sm"
		variant="ghost"
		onclick={() => {
			countdownRunning = false;
			seconds = COUNTDOWN_SECONDS;
		}}
	>
		<RotateCcw data-icon="inline-start" />
		{t('features.playground.common.reset')}
	</Button>
{/snippet}

{#snippet stepperControls()}
	<Button
		size="icon-sm"
		variant="secondary"
		aria-label={t('features.playground.common.decrease')}
		onclick={() => adjust(-100)}
	>
		<Minus />
	</Button>
	<Button
		size="icon-sm"
		variant="secondary"
		aria-label={t('features.playground.common.increase')}
		onclick={() => adjust(100)}
	>
		<Plus />
	</Button>
	<Button
		size="sm"
		variant="ghost"
		onclick={() => (stepperValue = Math.round(Math.random() * STEPPER_MAX * 0.2))}
	>
		<Shuffle data-icon="inline-start" />
		{t('features.playground.common.random')}
	</Button>
{/snippet}

{#snippet sliderControls()}
	<DemoControl label={t('features.playground.numberFlow.sliderLabel')}>
		<DemoSlider
			class="w-64"
			label={t('features.playground.numberFlow.sliderLabel')}
			maxValue={100}
			minValue={0}
			value={percent}
			onChange={(next: number) => (percent = next)}
		/>
	</DemoControl>
{/snippet}

<div use:demo.action>
	<PlaygroundPage meta={numberFlowMeta}>
		<DemoSection
			title={t('features.playground.numberFlow.liveTitle')}
			description={t('features.playground.numberFlow.liveDescription')}
		>
			{#snippet controls()}
				<Button size="sm" variant="secondary" onclick={() => (liveRunning = !liveRunning)}>
					{#if liveRunning}
						<Pause data-icon="inline-start" />
					{:else}
						<Play data-icon="inline-start" />
					{/if}
					{liveRunning
						? t('features.playground.common.pause')
						: t('features.playground.common.start')}
				</Button>
			{/snippet}
			<DemoStage>
				<div class="flex flex-col items-center gap-1">
					<NumberFlow class="text-5xl font-bold tabular-nums" value={liveValue} />
					<span class="text-sm text-muted-foreground">
						{t('features.playground.numberFlow.liveLabel')}
					</span>
				</div>
			</DemoStage>
		</DemoSection>

		<DemoSection
			title={t('features.playground.numberFlow.countdownTitle')}
			description={t('features.playground.numberFlow.countdownDescription')}
			controls={countdownControls}
		>
			<DemoStage>
				<NumberFlowGroup>
					<div class="flex items-baseline text-5xl font-bold tabular-nums">
						<NumberFlow format={{ minimumIntegerDigits: 2 }} trend={-1} value={minutes} />
						<span class="mx-1 text-muted-foreground">:</span>
						<NumberFlow
							digits={{ 1: { max: 5 } }}
							format={{ minimumIntegerDigits: 2 }}
							trend={-1}
							value={remainder}
						/>
					</div>
				</NumberFlowGroup>
			</DemoStage>
		</DemoSection>

		<DemoSection
			title={t('features.playground.numberFlow.stepperTitle')}
			description={t('features.playground.numberFlow.stepperDescription')}
			controls={stepperControls}
		>
			<DemoStage class="gap-10">
				<div class="flex flex-col items-center gap-1">
					<NumberFlow
						class="text-4xl font-bold tabular-nums"
						format={{ style: 'currency', currency: 'CNY' }}
						locales={languageStore.language}
						value={stepperValue}
					/>
					<span class="text-sm text-muted-foreground">
						{t('features.playground.numberFlow.stepperCurrency')}
					</span>
				</div>
				<div class="flex flex-col items-center gap-1">
					<NumberFlow
						class="text-4xl font-bold tabular-nums"
						locales={languageStore.language}
						suffix={t('features.playground.numberFlow.stepperUnit')}
						value={stepperValue}
					/>
					<span class="text-sm text-muted-foreground">
						{t('features.playground.numberFlow.stepperSuffix')}
					</span>
				</div>
			</DemoStage>
		</DemoSection>

		<DemoSection
			title={t('features.playground.numberFlow.sliderTitle')}
			description={t('features.playground.numberFlow.sliderDescription')}
			controls={sliderControls}
		>
			<DemoStage class="gap-10">
				<NumberFlow
					class="text-4xl font-bold tabular-nums"
					format={{ style: 'percent', maximumFractionDigits: 0 }}
					value={percent / 100}
				/>
				<NumberFlow
					class="text-4xl font-bold tabular-nums"
					format={{ minimumFractionDigits: 1, maximumFractionDigits: 1 }}
					suffix=" GB"
					value={(percent / 100) * 512}
				/>
			</DemoStage>
		</DemoSection>
	</PlaygroundPage>
</div>
