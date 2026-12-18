<script lang="ts">
	import DemoControl from '../demo-control.svelte';
	import DemoSection from '../demo-section.svelte';
	import DemoStage from '../demo-stage.svelte';
	import DemoSegmented from '../demo-segmented.svelte';
	import DemoSwatchPicker from '../demo-swatch-picker.svelte';
	import { DEMO_ACCENTS } from '../demo-palette.js';
	import PlaygroundPage from '../playground-page.svelte';
	import { t } from '#lib/i18n/index.js';
	import FluidOrb from './fluid-orb.svelte';
	import { fluidOrbMeta } from './meta.js';

	type OrbSize = 'sm' | 'md' | 'lg';

	/** 尺寸用分段而非滑块：size 变更会重建着色器程序，拖拽连续触发没有意义。 */
	const ORB_SIZES: Record<OrbSize, number> = { sm: 160, md: 240, lg: 320 };
	const ORB_TRIO = [DEMO_ACCENTS[0], DEMO_ACCENTS[1], DEMO_ACCENTS[3]] as const;

	let color = $state<string>(DEMO_ACCENTS[0]);
	let size = $state<OrbSize>('md');
</script>

{#snippet controls()}
	<DemoControl label={t('features.playground.common.color')}>
		<DemoSwatchPicker
			colors={DEMO_ACCENTS}
			label={t('features.playground.common.color')}
			value={color}
			onChange={(next: string) => (color = next)}
		/>
	</DemoControl>
	<DemoControl label={t('features.playground.common.size')}>
		<DemoSegmented
			label={t('features.playground.common.size')}
			options={[
				{ id: 'sm', label: 'S' },
				{ id: 'md', label: 'M' },
				{ id: 'lg', label: 'L' }
			]}
			value={size}
			onChange={(next: OrbSize) => (size = next)}
		/>
	</DemoControl>
{/snippet}

<PlaygroundPage meta={fluidOrbMeta}>
	<DemoSection
		title={t('features.playground.fluidOrb.singleTitle')}
		description={t('features.playground.fluidOrb.singleDescription')}
		{controls}
	>
		<DemoStage class="min-h-96">
			<FluidOrb {color} size={ORB_SIZES[size]} />
		</DemoStage>
		<p class="text-xs text-muted-foreground">
			{t('features.playground.fluidOrb.webglNote')}
		</p>
	</DemoSection>

	<DemoSection
		title={t('features.playground.fluidOrb.trioTitle')}
		description={t('features.playground.fluidOrb.trioDescription')}
	>
		<DemoStage class="gap-10">
			{#each ORB_TRIO as hex (hex)}
				<FluidOrb color={hex} size={128} />
			{/each}
		</DemoStage>
	</DemoSection>
</PlaygroundPage>
