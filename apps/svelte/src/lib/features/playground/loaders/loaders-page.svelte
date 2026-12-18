<script lang="ts">
	import { Button } from '#lib/components/ui/button/index.js';
	import { t } from '#lib/i18n/index.js';
	import DemoControl from '../demo-control.svelte';
	import DemoSection from '../demo-section.svelte';
	import DemoSlider from '../demo-slider.svelte';
	import DemoStage from '../demo-stage.svelte';
	import PlaygroundPage from '../playground-page.svelte';
	import Loader from './loader.svelte';
	import { LOADER_VARIANTS, type LoaderVariant } from './loader-variants.js';
	import { loadersMeta } from './meta.js';

	const SIZE_RANGE = { min: 16, max: 96, step: 4 };
	const SPEED_RANGE = { min: 0.25, max: 3, step: 0.25 };

	let size = $state(36);
	let speed = $state(1);
	let variant = $state<LoaderVariant>('spinner');
</script>

{#snippet controls()}
	<DemoControl label={t('features.playground.common.size')}>
		<DemoSlider
			label={t('features.playground.common.size')}
			maxValue={SIZE_RANGE.max}
			minValue={SIZE_RANGE.min}
			step={SIZE_RANGE.step}
			value={size}
			onChange={(next: number) => (size = next)}
		/>
	</DemoControl>
	<DemoControl label={t('features.playground.common.duration')}>
		<DemoSlider
			formatOptions={{ style: 'unit', unit: 'second' }}
			label={t('features.playground.common.duration')}
			maxValue={SPEED_RANGE.max}
			minValue={SPEED_RANGE.min}
			step={SPEED_RANGE.step}
			value={speed}
			onChange={(next: number) => (speed = next)}
		/>
	</DemoControl>
{/snippet}

<PlaygroundPage meta={loadersMeta}>
	<!-- 区块一：17 种变体全员展示墙，滑块统一调节尺寸与周期时长 -->
	<DemoSection
		title={t('features.playground.loaders.variantsTitle')}
		description={t('features.playground.loaders.variantsDescription')}
		{controls}
	>
		<!-- 5 列给 percent（宽度 size*1.4）留足余量，6 列在 size=96 时会横向溢出 -->
		<div class="grid gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
			<!-- 卡片高度不写死：随 size 撑开，grid 行内各卡等高、矮内容垂直居中 -->
			{#each LOADER_VARIANTS as item (item)}
				<div
					class="flex min-h-24 flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-muted/50 p-6"
				>
					<Loader {size} {speed} variant={item} />
					<span class="font-mono text-xs">{item}</span>
				</div>
			{/each}
		</div>
	</DemoSection>

	<!-- 区块二：选中一种变体并调节尺寸 / 周期时长，中央大号实时预览 -->
	<DemoSection
		title={t('features.playground.loaders.paramsTitle')}
		description={t('features.playground.loaders.paramsDescription')}
		{controls}
	>
		<div class="flex flex-col gap-4">
			<div class="flex flex-col gap-1.5">
				<span class="text-xs text-muted-foreground">
					{t('features.playground.loaders.variant')}
				</span>
				<div class="flex flex-wrap gap-2">
					{#each LOADER_VARIANTS as item (item)}
						<Button
							size="sm"
							variant={item === variant ? 'default' : 'outline'}
							class="font-mono text-xs"
							aria-label={item}
							onclick={() => (variant = item)}
						>
							{item}
						</Button>
					{/each}
				</div>
			</div>
			<DemoStage class="min-h-52">
				<Loader {size} {speed} {variant} />
			</DemoStage>
		</div>
	</DemoSection>
</PlaygroundPage>
