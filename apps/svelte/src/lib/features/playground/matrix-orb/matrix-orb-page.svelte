<script lang="ts">
	import DemoControl from '../demo-control.svelte';
	import DemoSection from '../demo-section.svelte';
	import DemoStage from '../demo-stage.svelte';
	import DemoSegmented from '../demo-segmented.svelte';
	import DemoSlider from '../demo-slider.svelte';
	import DemoSwitch from '../demo-switch.svelte';
	import DemoSwatchPicker from '../demo-swatch-picker.svelte';
	import { DEMO_ACCENTS } from '../demo-palette.js';
	import PlaygroundPage from '../playground-page.svelte';
	import { t } from '#lib/i18n/index.js';
	import MatrixOrb from './matrix-orb.svelte';
	import { matrixOrbMeta } from './meta.js';
	import type { MatrixOrbState } from './types.js';

	const ORB_STATES: MatrixOrbState[] = ['idle', 'listening', 'thinking'];

	let orbState = $state<MatrixOrbState>('idle');
	let autoLevel = $state(true);
	let level = $state(0.6);
	let dots = $state(11);
	let color = $state<string>(DEMO_ACCENTS[1]);

	const labels = $derived<Record<MatrixOrbState, string>>({
		idle: t('features.playground.matrixOrb.state.idle'),
		listening: t('features.playground.matrixOrb.state.listening'),
		thinking: t('features.playground.matrixOrb.state.thinking')
	});
</script>

{#snippet controls()}
	<DemoControl label={t('features.playground.matrixOrb.stateLabel')}>
		<DemoSegmented
			label={t('features.playground.matrixOrb.stateLabel')}
			options={ORB_STATES.map((id) => ({ id, label: labels[id] }))}
			value={orbState}
			onChange={(next: MatrixOrbState) => (orbState = next)}
		/>
	</DemoControl>
	<DemoSwitch
		label={t('features.playground.matrixOrb.autoLevel')}
		checked={autoLevel}
		onCheckedChange={(next: boolean) => (autoLevel = next)}
	/>
	{#if !autoLevel}
		<DemoControl label={t('features.playground.matrixOrb.level')}>
			<DemoSlider
				formatOptions={{ style: 'percent' }}
				label={t('features.playground.matrixOrb.level')}
				maxValue={1}
				minValue={0}
				step={0.05}
				value={level}
				onChange={(next: number) => (level = next)}
			/>
		</DemoControl>
	{/if}
	<DemoControl label={t('features.playground.matrixOrb.dots')}>
		<DemoSlider
			class="w-36"
			label={t('features.playground.matrixOrb.dots')}
			maxValue={17}
			minValue={5}
			step={2}
			value={dots}
			onChange={(next: number) => (dots = next)}
		/>
	</DemoControl>
	<DemoControl label={t('features.playground.common.color')}>
		<DemoSwatchPicker
			colors={DEMO_ACCENTS}
			label={t('features.playground.common.color')}
			value={color}
			onChange={(next: string) => (color = next)}
		/>
	</DemoControl>
{/snippet}

<PlaygroundPage meta={matrixOrbMeta}>
	<DemoSection
		title={t('features.playground.matrixOrb.stageTitle')}
		description={t('features.playground.matrixOrb.stageDescription')}
		{controls}
	>
		<DemoStage class="min-h-80">
			<MatrixOrb
				{color}
				{dots}
				{labels}
				level={autoLevel ? undefined : level}
				size={240}
				state={orbState}
			/>
		</DemoStage>
	</DemoSection>

	<DemoSection
		title={t('features.playground.matrixOrb.trioTitle')}
		description={t('features.playground.matrixOrb.trioDescription')}
	>
		<DemoStage class="gap-10">
			{#each ORB_STATES as item (item)}
				<MatrixOrb {color} {labels} size={140} state={item} />
			{/each}
		</DemoStage>
	</DemoSection>
</PlaygroundPage>
