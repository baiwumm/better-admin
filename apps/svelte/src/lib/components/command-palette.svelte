<script lang="ts">
	import { fromStore } from 'svelte/store';
	import { goto } from '$app/navigation';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import House from '@lucide/svelte/icons/house';
	import Monitor from '@lucide/svelte/icons/monitor';
	import Moon from '@lucide/svelte/icons/moon';
	import Sun from '@lucide/svelte/icons/sun';
	import BrandIcon from '#lib/components/brand-icon.svelte';
	import MenuIcon from '#lib/components/menu-icon.svelte';
	import * as Command from '#lib/components/ui/command/index.js';
	import { ENV } from '#lib/env.js';
	import {
		collectMenuSections,
		filterMenuSections,
		matchesCommandQuery,
		type CommandEntry
	} from '#lib/features/command/command-model.js';
	import { useMenus } from '#lib/hooks/use-menus.js';
	import { t } from '#lib/i18n/index.js';
	import { filterHiddenMenus } from '#lib/permission.js';
	import { designTheme } from '#lib/stores/design-theme-store.svelte.js';
	import type { ThemeMode } from '#lib/themes/design-theme.js';

	/**
	 * 全局命令面板（对齐 React CommandMenu）：
	 * - Ctrl+K / Cmd+K 切换开合，命令面板按顶层菜单分组拍平（不钻取）；
	 * - 中文 / 英文子串 + 拼音全拼 / 首字母前缀命中（keywords）；
	 * - 快捷链接组（文档 / Github / 博客）+ 主题组（浅色 / 深色 / 跟随系统，带揭示动画）。
	 */
	let { open = $bindable(false) } = $props();

	const menusQuery = fromStore(useMenus());
	const menuTree = $derived(menusQuery.current.data ?? []);

	let query = $state('');

	const translate = (key: string) => t(key);

	const menuSections = $derived(collectMenuSections(filterHiddenMenus(menuTree), translate));
	const filteredSections = $derived(filterMenuSections(menuSections, query));

	const quickLinks = $derived.by(() => {
		const links = [
			{
				id: 'link-docs',
				kind: 'docs',
				label: t('layout.sidebar.docs'),
				keywords: ['docs', 'document', 'wendang'],
				href: ENV.docsUrl
			},
			{
				id: 'link-github',
				kind: 'github',
				label: t('layout.sidebar.github'),
				keywords: ['github', 'repo', 'repository'],
				href: ENV.repoUrl
			},
			{
				id: 'link-blog',
				kind: 'blog',
				label: t('layout.sidebar.blog'),
				keywords: ['blog', 'boke'],
				href: ENV.blogUrl
			}
		];

		return links.filter((link) =>
			matchesCommandQuery(link.label.toLowerCase(), link.keywords, query)
		);
	});

	const THEME_ENTRIES: { id: string; mode: ThemeMode; labelKey: string; keywords: string }[] = [
		{
			id: 'theme-light',
			mode: 'light',
			labelKey: 'layout.prefs.themeMode.light',
			keywords: 'light'
		},
		{ id: 'theme-dark', mode: 'dark', labelKey: 'layout.prefs.themeMode.dark', keywords: 'dark' },
		{
			id: 'theme-system',
			mode: 'system',
			labelKey: 'layout.prefs.themeMode.system',
			keywords: 'system auto'
		}
	];

	const themeEntries = $derived(
		THEME_ENTRIES.filter((entry) =>
			`${t(entry.labelKey)}${entry.keywords}`.toLowerCase().includes(query.trim().toLowerCase())
		)
	);

	const totalCount = $derived(
		filteredSections.reduce((sum, section) => sum + section.entries.length, 0) +
			quickLinks.length +
			themeEntries.length
	);

	$effect(() => {
		if (!open) {
			query = '';
		}
	});

	function handleStateChange(state: Readonly<{ search: string }>) {
		query = state.search;
	}

	function handleKeydown(event: KeyboardEvent) {
		if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
			event.preventDefault();
			open = !open;
		}
	}

	function handleMenuSelect(entry: CommandEntry) {
		open = false;

		if (entry.to.startsWith('https://')) {
			window.open(entry.to, '_blank', 'noopener,noreferrer');
		} else {
			void goto(entry.to);
		}
	}

	function handleLinkSelect(href: string) {
		open = false;
		window.open(href, '_blank', 'noopener,noreferrer');
	}

	function handleThemeSelect(mode: ThemeMode) {
		open = false;
		designTheme.setThemeMode(mode);
	}

	function lastTrail(entry: CommandEntry): string | undefined {
		return entry.trail.length > 0 ? entry.trail[entry.trail.length - 1] : undefined;
	}
</script>

<svelte:window onkeydown={handleKeydown} />

<Command.Dialog
	bind:open
	shouldFilter={false}
	onStateChange={handleStateChange}
	title={t('layout.command.palette')}
	description={t('layout.command.search')}
>
	<Command.Input
		placeholder={t('layout.command.placeholder')}
		aria-label={t('layout.command.search')}
	/>
	<Command.List aria-label={t('layout.command.results')}>
		{#if totalCount === 0}
			<div class="py-6 text-center text-sm text-muted-foreground">
				{t('layout.command.empty')}
			</div>
		{:else}
			{#each filteredSections as section (section.id)}
				<Command.Group heading={section.title} value={`menu-section-${section.id}`}>
					{#each section.entries as entry (entry.id)}
						<Command.Item value={`menu-${entry.to}`} onSelect={() => handleMenuSelect(entry)}>
							<MenuIcon name={entry.icon} class="size-4 shrink-0" />
							{#if lastTrail(entry)}
								<span class="truncate text-muted-foreground">
									{lastTrail(entry)} ›
								</span>
							{/if}
							<span class="truncate">{entry.label}</span>
							{#if entry.trail.length === 0}
								<ChevronRight class="ml-auto size-3.5 opacity-40" aria-hidden="true" />
							{/if}
						</Command.Item>
					{/each}
				</Command.Group>
			{/each}

			{#if quickLinks.length > 0}
				<Command.Group heading={t('layout.command.quickLinks')} value="command-quick-links-section">
					{#each quickLinks as link (link.id)}
						<Command.Item value={link.id} onSelect={() => handleLinkSelect(link.href)}>
							<span aria-hidden="true" class="contents">
								{#if link.kind === 'github'}
									<BrandIcon name="github" class="size-4 shrink-0" />
								{:else if link.kind === 'docs'}
									<BookOpen class="size-4 shrink-0" />
								{:else}
									<House class="size-4 shrink-0" />
								{/if}
							</span>
							<span>{link.label}</span>
						</Command.Item>
					{/each}
				</Command.Group>
			{/if}

			{#if themeEntries.length > 0}
				<Command.Group heading={t('layout.command.themeGroup')} value="command-theme-section">
					{#each themeEntries as entry (entry.id)}
						<Command.Item value={entry.id} onSelect={() => handleThemeSelect(entry.mode)}>
							<span aria-hidden="true" class="contents">
								{#if entry.mode === 'light'}
									<Sun class="size-4 shrink-0" />
								{:else if entry.mode === 'dark'}
									<Moon class="size-4 shrink-0" />
								{:else}
									<Monitor class="size-4 shrink-0" />
								{/if}
							</span>
							<span>{t(entry.labelKey)}</span>
						</Command.Item>
					{/each}
				</Command.Group>
			{/if}
		{/if}
	</Command.List>
</Command.Dialog>
