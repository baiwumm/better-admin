<script lang="ts">
	import DemoControl from '../demo-control.svelte';
	import DemoSection from '../demo-section.svelte';
	import DemoSegmented from '../demo-segmented.svelte';
	import DemoSwatchPicker from '../demo-swatch-picker.svelte';
	import DemoSwitch from '../demo-switch.svelte';
	import { DEMO_ACCENTS } from '../demo-palette.js';
	import PlaygroundPage from '../playground-page.svelte';
	import { t } from '#lib/i18n/index.js';
	import CodeBlock from './code-block.svelte';
	import { CODE_SAMPLES, CODE_SAMPLE_LANGUAGES, type CodeSampleLanguage } from './code-samples.js';
	import { codeBlockMeta } from './meta.js';

	type ThemeMode = 'auto' | 'light' | 'dark';

	const THEME_MODES: ThemeMode[] = ['auto', 'light', 'dark'];
	const LANGUAGE_OPTIONS = CODE_SAMPLE_LANGUAGES.map((id) => ({ id, label: id }));

	/** 主题色派生区固定展示的语言（短、彩色 token 多，最能体现派生效果）。 */
	const ACCENT_SAMPLE = CODE_SAMPLES.css;

	/** 无边框嵌入区的行内示例。 */
	const INLINE_SAMPLE = `pnpm --dir apps/svelte add -E motion prismjs`;

	let language = $state<CodeSampleLanguage>('tsx');
	let mode = $state<ThemeMode>('auto');
	let showLineNumbers = $state(true);
	let highlight = $state(false);
	let accent = $state<string>(DEMO_ACCENTS[0]);

	const sample = $derived(CODE_SAMPLES[language]);
	const modeOptions = $derived(
		THEME_MODES.map((id) => ({
			id,
			label: t(`features.playground.codeBlock.mode.${id}`)
		}))
	);
</script>

{#snippet controls()}
	<DemoControl label={t('features.playground.codeBlock.language')}>
		<DemoSegmented
			label={t('features.playground.codeBlock.language')}
			options={LANGUAGE_OPTIONS}
			value={language}
			onChange={(next: CodeSampleLanguage) => (language = next)}
		/>
	</DemoControl>
	<DemoControl label={t('features.playground.codeBlock.mode')}>
		<DemoSegmented
			label={t('features.playground.codeBlock.mode')}
			options={modeOptions}
			value={mode}
			onChange={(next: ThemeMode) => (mode = next)}
		/>
	</DemoControl>
	<DemoSwitch
		label={t('features.playground.codeBlock.lineNumbers')}
		checked={showLineNumbers}
		onCheckedChange={(next: boolean) => (showLineNumbers = next)}
	/>
	<DemoSwitch
		label={t('features.playground.codeBlock.highlightLines')}
		checked={highlight}
		onCheckedChange={(next: boolean) => (highlight = next)}
	/>
{/snippet}

{#snippet accentControls()}
	<DemoControl label={t('features.playground.codeBlock.accent')}>
		<DemoSwatchPicker
			colors={DEMO_ACCENTS}
			label={t('features.playground.codeBlock.accent')}
			value={accent}
			onChange={(next: string) => (accent = next)}
		/>
	</DemoControl>
{/snippet}

<PlaygroundPage meta={codeBlockMeta}>
	<DemoSection
		title={t('features.playground.codeBlock.languagesTitle')}
		description={t('features.playground.codeBlock.languagesDescription')}
		{controls}
	>
		<CodeBlock
			{accent}
			code={sample.code}
			filename={sample.filename}
			highlightLines={highlight ? [2, 3, 4] : undefined}
			{language}
			{mode}
			{showLineNumbers}
		/>
	</DemoSection>

	<DemoSection
		title={t('features.playground.codeBlock.accentTitle')}
		description={t('features.playground.codeBlock.accentDescription')}
		controls={accentControls}
	>
		<div class="grid gap-4 lg:grid-cols-2">
			<CodeBlock
				{accent}
				code={ACCENT_SAMPLE.code}
				filename={`${ACCENT_SAMPLE.filename} · light`}
				language="css"
				mode="light"
				showCopyButton={false}
			/>
			<CodeBlock
				{accent}
				code={ACCENT_SAMPLE.code}
				filename={`${ACCENT_SAMPLE.filename} · dark`}
				language="css"
				mode="dark"
				showCopyButton={false}
			/>
		</div>
	</DemoSection>

	<DemoSection
		title={t('features.playground.codeBlock.inlineTitle')}
		description={t('features.playground.codeBlock.inlineDescription')}
	>
		<p class="text-sm">{t('features.playground.codeBlock.inlineLead')}</p>
		<!--
			单行命令 + 浮动复制按钮：容器给最小高度容纳按钮（overflow-hidden 会裁切）并预留右侧空间；
			viewport 是 flex-1 会撑满高度、代码贴顶，改成 flex + items-center 让代码与按钮同轴居中
		-->
		<div class="rounded-3xl border border-border bg-muted/40 px-3">
			<CodeBlock
				{accent}
				code={INLINE_SAMPLE}
				language="bash"
				showFrame={false}
				showLineNumbers={false}
				class="min-h-12 pr-12 [&>div]:flex [&>div]:items-center"
			/>
		</div>
	</DemoSection>
</PlaygroundPage>
