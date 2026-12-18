<script lang="ts">
	import type { HTMLAttributes } from 'svelte/elements';
	import { cn } from '#lib/utils.js';
	import { buildTheme, styleForTypes, type ThemeMode } from './code-theme.js';
	import CopyButton from './copy-button.svelte';
	import { tokenizeLines, type LineToken } from './prism.js';

	type CodeBlockProps = Omit<HTMLAttributes<HTMLDivElement>, 'children' | 'style'> & {
		/** 源码 */
		code: string;
		/** Prism 语言 id，如 "tsx"、"css"、"json"、"bash" */
		language?: string;
		/** 任意 hex，整套主题由它的色相派生 */
		accent?: string;
		/** "auto" 跟随页面主题；"dark" / "light" 固定 */
		mode?: 'auto' | ThemeMode;
		/** 头部显示的文件名，缺省显示语言 id */
		filename?: string;
		/** 外框（背景 / 边框 / 圆角 / 头部）；关闭只渲染代码 */
		showFrame?: boolean;
		/** 头部栏（外框关闭时无效） */
		showHeader?: boolean;
		/** 行号栏 */
		showLineNumbers?: boolean;
		/** 复制按钮 */
		showCopyButton?: boolean;
		/** 1 基行号高亮（accent 淡色底） */
		highlightLines?: number[];
		class?: string;
		style?: string;
	};

	/** 头部 macOS 窗口风格三色圆点（关闭 / 最小化 / 缩放的标准色，纯装饰）。 */
	const TRAFFIC_LIGHTS = ['#FF5F57', '#FEBC2E', '#28C840'] as const;

	let {
		code,
		language = 'tsx',
		accent = '#F75001',
		mode = 'auto',
		filename,
		showFrame = true,
		showHeader = true,
		showLineNumbers = true,
		showCopyButton = true,
		highlightLines,
		class: className,
		style: extraStyle,
		...restProps
	}: CodeBlockProps = $props();

	/** 读取页面当前深浅色（与 React 端同源：根节点 class / data-theme 优先）。 */
	function resolvePageMode(): ThemeMode {
		const root = document.documentElement;

		if (root.classList.contains('dark')) return 'dark';
		if (root.classList.contains('light')) return 'light';
		const attr = root.getAttribute('data-theme');

		if (attr === 'dark') return 'dark';
		if (attr === 'light') return 'light';
		if (typeof window.matchMedia !== 'function') return 'dark';

		return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
	}

	let pageMode = $state<ThemeMode>('dark');

	$effect(() => {
		if (typeof document === 'undefined') return;

		pageMode = resolvePageMode();
		const observer = new MutationObserver(() => {
			pageMode = resolvePageMode();
		});

		observer.observe(document.documentElement, {
			attributes: true,
			attributeFilter: ['class', 'data-theme']
		});
		const media =
			typeof window.matchMedia === 'function'
				? window.matchMedia('(prefers-color-scheme: dark)')
				: null;
		const onChange = () => (pageMode = resolvePageMode());

		media?.addEventListener?.('change', onChange);

		return () => {
			observer.disconnect();
			media?.removeEventListener?.('change', onChange);
		};
	});

	const safeLanguage = $derived(typeof language === 'string' ? language : 'tsx');
	const safeMode = $derived<ThemeMode>(mode === 'light' || mode === 'dark' ? mode : pageMode);
	const theme = $derived(buildTheme(accent, safeMode));
	const trimmed = $derived(
		(typeof code === 'string' ? code : String(code ?? '')).replace(/^\n+/, '').trimEnd()
	);
	const lines = $derived<LineToken[][]>(tokenizeLines(trimmed, safeLanguage));
	const highlighted = $derived(new Set(Array.isArray(highlightLines) ? highlightLines : []));
	const gutterWidth = $derived(`${String(lines.length).length}ch`);
	const showHeaderBar = $derived(showFrame && showHeader);

	const cssStyle = $derived.by(() => {
		const { colors } = theme;
		const vars = {
			'--cb-accent': colors.accent,
			'--cb-bg': colors.bg,
			'--cb-border': colors.border,
			'--cb-header-bg': colors.headerBg,
			'--cb-plain': colors.plain,
			'--cb-muted': colors.muted,
			'--cb-gutter': colors.gutter,
			'--cb-hover-wash': colors.hoverWash,
			'--cb-float-bg': colors.floatBg,
			'--cb-selection': colors.selection,
			'--cb-line-wash': colors.lineWash
		};
		const base = Object.entries(vars)
			.map(([key, value]) => `${key}: ${value};`)
			.join(' ');

		return extraStyle ? `${base} ${extraStyle}` : base;
	});

	function tokenStyle(token: LineToken) {
		const style = styleForTypes(theme, token.types);

		if (!style) return undefined;

		return `color: ${style.color ?? 'inherit'};${style.fontStyle ? ` font-style: ${style.fontStyle};` : ''}`;
	}
</script>

<div
	class={cn(
		'group relative flex flex-col overflow-hidden text-left',
		showFrame && 'rounded-2xl border border-(--cb-border) bg-(--cb-bg)',
		className
	)}
	data-slot="code-block"
	style={cssStyle}
	{...restProps}
>
	{#if showHeaderBar}
		<div
			class="flex h-10 shrink-0 items-center gap-3 border-b border-(--cb-border) bg-(--cb-header-bg) px-3.5 backdrop-blur-md"
			data-slot="code-block-header"
		>
			<span aria-hidden="true" class="flex shrink-0 items-center gap-1.5">
				{#each TRAFFIC_LIGHTS as color (color)}
					<!-- 固定三色装饰圆点（macOS 窗口色），非主题语义色，保留内联背景色 -->
					<span class="size-3 rounded-full" style={`background-color: ${color}`}></span>
				{/each}
			</span>
			<span class="min-w-0 flex-1 truncate font-mono text-xs text-(--cb-muted)">
				{filename ?? safeLanguage}
			</span>
			{#if showCopyButton}
				<CopyButton code={trimmed} />
			{/if}
		</div>
	{/if}

	{#if !showHeaderBar && showCopyButton}
		<CopyButton code={trimmed} floating />
	{/if}

	<!-- 可滚动区域需可聚焦以支持键盘滚动（WCAG 2.1.1）；region 已有语义角色，显式允许 tabindex -->
	<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
	<div
		aria-label={filename ?? `${safeLanguage} code`}
		class={cn(
			'min-h-0 flex-1 [scrollbar-width:thin] [scrollbar-color:var(--cb-border)_transparent] overflow-auto outline-none selection:bg-(--cb-selection) focus-visible:ring-2 focus-visible:ring-(--cb-accent)/40',
			showFrame && 'py-3'
		)}
		data-slot="code-block-viewport"
		role="region"
		tabindex="0"
	>
		<pre
			class="w-max min-w-full font-mono text-[13px] leading-6 [tab-size:4]"
			data-slot="code-block-pre">{#each lines as line, i (i)}<div
					class={cn(
						'relative flex min-w-full',
						showFrame && 'px-3.5',
						highlighted.has(i + 1) && 'bg-(--cb-line-wash)'
					)}>{#if showLineNumbers}<span
							aria-hidden="true"
							class="mr-4 shrink-0 text-right text-(--cb-gutter) select-none"
							style={`width: ${gutterWidth}`}>{i + 1}</span
						>{/if}<span class="pr-3.5"
						>{#each line as token, key (key)}<span style={tokenStyle(token)}>{token.content}</span
							>{/each}</span
					></div>{/each}</pre>
	</div>
</div>
