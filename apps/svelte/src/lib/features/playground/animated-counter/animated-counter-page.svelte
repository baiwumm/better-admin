<script lang="ts">
	import Minus from '@lucide/svelte/icons/minus';
	import Plus from '@lucide/svelte/icons/plus';
	import Shuffle from '@lucide/svelte/icons/shuffle';
	import { Button } from '#lib/components/ui/button/index.js';
	import { t } from '#lib/i18n/index.js';
	import DemoControl from '../demo-control.svelte';
	import DemoSection from '../demo-section.svelte';
	import DemoSegmented from '../demo-segmented.svelte';
	import DemoSlider from '../demo-slider.svelte';
	import DemoStage from '../demo-stage.svelte';
	import DemoSwitch from '../demo-switch.svelte';
	import PlaygroundPage from '../playground-page.svelte';
	import AnimatedCounter from './animated-counter.svelte';
	import type { Grouping } from './animated-counter-utils.js';
	import { animatedCounterMeta } from './meta.js';

	const BASIC_INITIAL = 1_024;
	const PRICE_INITIAL = 12_345.67;
	const ODOMETER_INITIAL = 42;
	const BALANCE_INITIAL = 250;

	const GROUPING_OPTIONS: { id: Grouping; label: string }[] = [
		{ id: 'western', label: '1,234,567' },
		{ id: 'indian', label: '12,34,567' }
	];

	// 基础计数
	let basic = $state(BASIC_INITIAL);
	let duration = $state(0.6);

	// 格式化
	let price = $state(PRICE_INITIAL);
	let grouping = $state<Grouping>('western');

	// 里程表 / 余额
	let odometer = $state(ODOMETER_INITIAL);
	let balance = $state(BALANCE_INITIAL);
	let padded = $state(true);
</script>

{#snippet basicControls()}
	<Button
		size="icon-sm"
		variant="secondary"
		aria-label={t('features.playground.common.decrease')}
		onclick={() => (basic -= 1)}
	>
		<Minus />
	</Button>
	<Button
		size="icon-sm"
		variant="secondary"
		aria-label={t('features.playground.common.increase')}
		onclick={() => (basic += 1)}
	>
		<Plus />
	</Button>
	<Button size="sm" variant="secondary" onclick={() => (basic += 100)}>+100</Button>
	<Button size="sm" variant="ghost" onclick={() => (basic = Math.round(Math.random() * 99_999))}>
		<Shuffle data-icon="inline-start" />
		{t('features.playground.common.random')}
	</Button>
	<DemoControl label={t('features.playground.common.duration')}>
		<DemoSlider
			formatOptions={{ style: 'unit', unit: 'second', maximumFractionDigits: 1 }}
			label={t('features.playground.common.duration')}
			maxValue={2}
			minValue={0.2}
			step={0.1}
			value={duration}
			onChange={(next: number) => (duration = next)}
		/>
	</DemoControl>
{/snippet}

{#snippet formatControls()}
	<Button
		size="sm"
		variant="secondary"
		onclick={() => (price = Math.round(Math.random() * 999_999_999) / 100)}
	>
		<Shuffle data-icon="inline-start" />
		{t('features.playground.common.random')}
	</Button>
	<DemoControl label={t('features.playground.animatedCounter.grouping')}>
		<DemoSegmented
			label={t('features.playground.animatedCounter.grouping')}
			options={GROUPING_OPTIONS}
			value={grouping}
			onChange={(next: Grouping) => (grouping = next)}
		/>
	</DemoControl>
{/snippet}

{#snippet odometerControls()}
	<Button size="sm" variant="secondary" onclick={() => (odometer += 1)}>
		<Plus data-icon="inline-start" />
		{t('features.playground.animatedCounter.odometerTick')}
	</Button>
	<DemoSwitch
		label={t('features.playground.animatedCounter.padStart')}
		checked={padded}
		onCheckedChange={(next: boolean) => (padded = next)}
	/>
	<Button size="sm" variant="secondary" onclick={() => (balance -= 175)}>
		<Minus data-icon="inline-start" />
		{t('features.playground.animatedCounter.spend')}
	</Button>
	<Button size="sm" variant="secondary" onclick={() => (balance += 300)}>
		<Plus data-icon="inline-start" />
		{t('features.playground.animatedCounter.earn')}
	</Button>
{/snippet}

{#snippet pricePrefix()}
	<span class="mr-1 text-2xl text-muted-foreground">¥</span>
{/snippet}

<PlaygroundPage meta={animatedCounterMeta}>
	<DemoSection
		title={t('features.playground.animatedCounter.basicTitle')}
		description={t('features.playground.animatedCounter.basicDescription')}
		controls={basicControls}
	>
		<DemoStage>
			<AnimatedCounter {duration} value={basic} class="text-5xl font-bold" />
		</DemoStage>
	</DemoSection>

	<DemoSection
		title={t('features.playground.animatedCounter.formatTitle')}
		description={t('features.playground.animatedCounter.formatDescription')}
		controls={formatControls}
	>
		<DemoStage>
			<AnimatedCounter
				decimals={2}
				{grouping}
				value={price}
				prefix={pricePrefix}
				class="text-4xl font-bold"
			/>
		</DemoStage>
	</DemoSection>

	<DemoSection
		title={t('features.playground.animatedCounter.odometerTitle')}
		description={t('features.playground.animatedCounter.odometerDescription')}
		controls={odometerControls}
	>
		<DemoStage class="gap-10">
			<div class="flex flex-col items-center gap-1">
				<AnimatedCounter
					padStart={padded ? 6 : 1}
					value={odometer}
					separator=""
					class="rounded-2xl bg-foreground px-4 py-1 font-mono text-4xl font-bold text-background"
				/>
				<span class="text-sm text-muted-foreground">
					{t('features.playground.animatedCounter.odometerLabel')}
				</span>
			</div>
			<div class="flex flex-col items-center gap-1">
				<AnimatedCounter
					decimals={2}
					value={balance}
					prefix="$"
					class={balance < 0
						? 'text-4xl font-bold text-destructive'
						: 'text-4xl font-bold text-success'}
				/>
				<span class="text-sm text-muted-foreground">
					{t('features.playground.animatedCounter.balanceLabel')}
				</span>
			</div>
		</DemoStage>
	</DemoSection>
</PlaygroundPage>
