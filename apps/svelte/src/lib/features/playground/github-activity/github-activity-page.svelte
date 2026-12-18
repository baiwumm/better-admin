<script lang="ts">
	import { languageStore } from '#lib/stores/language-store.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import DemoControl from '../demo-control.svelte';
	import DemoSection from '../demo-section.svelte';
	import DemoSegmented from '../demo-segmented.svelte';
	import DemoSwitch from '../demo-switch.svelte';
	import { DEMO_ACCENTS } from '../demo-palette.js';
	import PlaygroundPage from '../playground-page.svelte';
	import GitHubActivity from './github-activity.svelte';
	import { DEMO_REPOS, GITHUB_SCALE, buildContributions } from './github-activity-data.js';
	import type { Contribution } from './github-activity-types.js';
	import { githubActivityMeta } from './meta.js';

	type Months = '3' | '6' | '12';
	type CellSize = '9' | '11' | '13';
	type AccentKey = 'green' | 'blue' | 'purple' | 'scale';

	const ACCENTS: Record<AccentKey, string | string[]> = {
		green: '#39d353',
		blue: DEMO_ACCENTS[0],
		purple: DEMO_ACCENTS[3],
		scale: [...GITHUB_SCALE]
	};

	const MONTH_OPTIONS = (['3', '6', '12'] as Months[]).map((id) => ({
		id,
		label: id
	}));
	const CELL_OPTIONS = (['9', '11', '13'] as CellSize[]).map((id) => ({
		id,
		label: `${id}px`
	}));

	let months = $state<Months>('12');
	let cellSize = $state<CellSize>('11');
	let accent = $state<AccentKey>('green');
	let showMonths = $state(true);
	const contributions = buildContributions();

	const accentOptions = $derived(
		(Object.keys(ACCENTS) as AccentKey[]).map((id) => ({
			id,
			label: t(`features.playground.githubActivity.accent.${id}`)
		}))
	);

	const dateFormat = $derived(
		new Intl.DateTimeFormat(languageStore.language, { dateStyle: 'medium' })
	);

	function formatDay(day: Contribution) {
		return t('features.playground.githubActivity.day', {
			count: day.count,
			date: dateFormat.format(new Date(`${day.date}T00:00:00`))
		});
	}

	function formatHeading(total: number, yearValue: number | null) {
		return t('features.playground.githubActivity.heading', {
			count: total,
			year: yearValue ?? ''
		});
	}

	const toggleLabels = $derived({
		show: t('features.playground.githubActivity.showRepos'),
		hide: t('features.playground.githubActivity.hideRepos')
	});
</script>

{#snippet controls()}
	<DemoControl label={t('features.playground.githubActivity.months')}>
		<DemoSegmented
			label={t('features.playground.githubActivity.months')}
			options={MONTH_OPTIONS}
			value={months}
			onChange={(next: Months) => (months = next)}
		/>
	</DemoControl>
	<DemoControl label={t('features.playground.githubActivity.cellSize')}>
		<DemoSegmented
			label={t('features.playground.githubActivity.cellSize')}
			options={CELL_OPTIONS}
			value={cellSize}
			onChange={(next: CellSize) => (cellSize = next)}
		/>
	</DemoControl>
	<DemoControl label={t('features.playground.githubActivity.accent')}>
		<DemoSegmented
			label={t('features.playground.githubActivity.accent')}
			options={accentOptions}
			value={accent}
			onChange={(next: AccentKey) => (accent = next)}
		/>
	</DemoControl>
	<DemoSwitch
		label={t('features.playground.githubActivity.showMonths')}
		checked={showMonths}
		onCheckedChange={(next: boolean) => (showMonths = next)}
	/>
{/snippet}

{#snippet stage()}
	<div class="flex justify-center overflow-x-auto py-2">
		<GitHubActivity
			accent={ACCENTS[accent]}
			cellSize={Number(cellSize)}
			{contributions}
			{formatDay}
			{formatHeading}
			label={t('features.playground.githubActivity.topLabel')}
			months={Number(months)}
			repos={DEMO_REPOS}
			{showMonths}
			{toggleLabels}
			class="border border-border"
		/>
	</div>
{/snippet}

<PlaygroundPage meta={githubActivityMeta}>
	<DemoSection
		title={t('features.playground.githubActivity.heatmapTitle')}
		description={t('features.playground.githubActivity.heatmapDescription')}
		{controls}
	>
		{@render stage()}
	</DemoSection>
</PlaygroundPage>
