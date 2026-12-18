<script lang="ts">
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Sparkles from '@lucide/svelte/icons/sparkles';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { t } from '#lib/i18n/index.js';
	import DemoControl from '../demo-control.svelte';
	import DemoSection from '../demo-section.svelte';
	import DemoSegmented from '../demo-segmented.svelte';
	import DemoSlider from '../demo-slider.svelte';
	import { createDemoActive } from '../demo-active.svelte.js';
	import PlaygroundPage from '../playground-page.svelte';
	import { generateArtworkDataUrl } from './artwork.js';
	import GridReveal from './grid-reveal.svelte';
	import { gridRevealMeta } from './meta.js';

	type AspectKey = '1:1' | '4:3' | '16:9';
	type Phase = 'idle' | 'generating' | 'done';

	const ASPECTS: Record<AspectKey, number> = {
		'1:1': 1,
		'4:3': 4 / 3,
		'16:9': 16 / 9
	};
	const ASPECT_OPTIONS = (Object.keys(ASPECTS) as AspectKey[]).map((id) => ({
		id,
		label: id
	}));

	/** 模拟生成的进度步长（ms）。 */
	const TICK_MS = 80;

	const demo = createDemoActive();

	// ---------------- 模拟 AI 出图 ----------------
	let phase = $state<Phase>('idle');
	let seed = $state(1);
	let progress = $state(0);
	let src = $state<string | null>(null);
	let revealed = $state(false);
	let aspect = $state<AspectKey>('4:3');
	let durationSec = $state(4);

	// 每 tick 重排 setTimeout：进度满时在回调内一次性切换到 done
	$effect(() => {
		if (!demo.state.active || phase !== 'generating') return;

		const timer = setTimeout(() => {
			const next = Math.min(1, progress + TICK_MS / (durationSec * 1000));

			progress = next;
			if (next >= 1) {
				src = generateArtworkDataUrl(seed);
				phase = 'done';
			}
		}, TICK_MS);

		return () => clearTimeout(timer);
	});

	function generate() {
		seed += 1;
		src = null;
		revealed = false;
		progress = 0;
		phase = 'generating';
	}

	const generating = $derived(phase === 'generating');
	const caption = $derived(
		generating
			? t('features.playground.gridReveal.captionGenerating', {
					percent: Math.round(progress * 100)
				})
			: phase === 'done'
				? t('features.playground.gridReveal.captionDone')
				: t('features.playground.gridReveal.captionIdle')
	);

	// ---------------- 受控进度 ----------------
	let percent = $state(30);

	function onRevealComplete() {
		revealed = true;
	}
</script>

{#snippet generateControls()}
	<Button size="sm" disabled={generating} onclick={generate}>
		{#if phase === 'idle'}
			<Sparkles data-icon="inline-start" />
			{t('features.playground.gridReveal.generate')}
		{:else}
			<RotateCcw data-icon="inline-start" />
			{t('features.playground.gridReveal.regenerate')}
		{/if}
	</Button>
	<DemoControl label={t('features.playground.gridReveal.aspect')}>
		<DemoSegmented
			label={t('features.playground.gridReveal.aspect')}
			options={ASPECT_OPTIONS}
			value={aspect}
			onChange={(next: AspectKey) => (aspect = next)}
		/>
	</DemoControl>
	<DemoControl label={t('features.playground.common.duration')}>
		<DemoSlider
			formatOptions={{ style: 'unit', unit: 'second' }}
			label={t('features.playground.common.duration')}
			maxValue={10}
			minValue={2}
			value={durationSec}
			onChange={(next: number) => (durationSec = next)}
		/>
	</DemoControl>
	{#if revealed}
		<Badge variant="secondary" class="border-success/30 bg-success/10 text-success">
			{t('features.playground.gridReveal.revealed')}
		</Badge>
	{/if}
{/snippet}

{#snippet controlledControls()}
	<DemoControl label={t('features.playground.gridReveal.progress')}>
		<DemoSlider
			class="w-64"
			label={t('features.playground.gridReveal.progress')}
			maxValue={100}
			minValue={0}
			value={percent}
			onChange={(next: number) => (percent = next)}
		/>
	</DemoControl>
{/snippet}

<PlaygroundPage meta={gridRevealMeta}>
	<div class="flex flex-col gap-4" use:demo.action>
		<DemoSection
			title={t('features.playground.gridReveal.generateTitle')}
			description={t('features.playground.gridReveal.generateDescription')}
			controls={generateControls}
		>
			<div class="mx-auto w-full max-w-xl">
				<GridReveal
					alt={t('features.playground.gridReveal.alt')}
					aspect={ASPECTS[aspect]}
					{caption}
					estimatedDuration={durationSec * 1000}
					progress={generating ? progress : undefined}
					{src}
					{onRevealComplete}
				/>
			</div>
		</DemoSection>

		<DemoSection
			title={t('features.playground.gridReveal.controlledTitle')}
			description={t('features.playground.gridReveal.controlledDescription')}
			controls={controlledControls}
		>
			<div class="mx-auto w-full max-w-md">
				<GridReveal aspect={16 / 9} progress={percent / 100} src={null} />
			</div>
		</DemoSection>
	</div>
</PlaygroundPage>
