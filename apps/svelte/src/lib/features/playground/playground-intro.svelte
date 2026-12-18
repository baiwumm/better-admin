<script lang="ts">
	import type { Snippet } from 'svelte';
	import { goto } from '$app/navigation';
	import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
	import BookOpen from '@lucide/svelte/icons/book-open';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import FileCode2 from '@lucide/svelte/icons/file-code-2';
	import FolderGit2 from '@lucide/svelte/icons/folder-git-2';
	import Package from '@lucide/svelte/icons/package';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { t } from '#lib/i18n/index.js';
	import { npmUrl, sourceUrl } from './constants.js';
	import type { DemoMeta, DemoPackage } from './types.js';

	/**
	 * 演示页页首信息卡（对齐 React PlaygroundIntro）：标题区 → 依赖区 →
	 * 源码链接 + 项目内使用跳转。版本号从本端 package.json 自动读取。
	 */
	let { meta }: { meta: DemoMeta } = $props();
</script>

{#snippet introSection(label: string, body: Snippet)}
	<div class="flex flex-col gap-1.5">
		<span class="text-xs font-medium text-muted-foreground">{label}</span>
		{@render body()}
	</div>
{/snippet}

{#snippet packageChip(pkg: DemoPackage)}
	<span
		class="inline-flex items-center gap-0.5 rounded-full border border-border bg-muted/50 py-0.5 pr-1 pl-2.5"
	>
		<span class="mr-1 font-mono text-xs text-foreground">
			{pkg.name}<span class="text-muted-foreground">@{pkg.version}</span>
		</span>
		<a
			href={pkg.npm ?? npmUrl(pkg.name)}
			target="_blank"
			rel="noopener noreferrer"
			aria-label={t('features.playground.intro.npm')}
			title={t('features.playground.intro.npm')}
			class="grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
		>
			<Package class="size-3.5" />
		</a>
		<a
			href={pkg.github}
			target="_blank"
			rel="noopener noreferrer"
			aria-label={t('features.playground.intro.github')}
			title={t('features.playground.intro.github')}
			class="grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
		>
			<FolderGit2 class="size-3.5" />
		</a>
		{#if pkg.docs}
			<a
				href={pkg.docs}
				target="_blank"
				rel="noopener noreferrer"
				aria-label={t('features.playground.intro.docs')}
				title={t('features.playground.intro.docs')}
				class="grid size-6 shrink-0 place-items-center rounded-full text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
			>
				<BookOpen class="size-3.5" />
			</a>
		{/if}
	</span>
{/snippet}

{#snippet scenario()}
	<p class="text-sm">{t(meta.scenarioKey)}</p>
{/snippet}

{#snippet dependencies()}
	<div class="flex flex-wrap items-center gap-2">
		{#if meta.packages.length === 0}
			<Badge variant="secondary" class="border-success/30 bg-success/10 text-success">
				{t('features.playground.intro.zeroDependency')}
			</Badge>
		{:else}
			{#each meta.packages as pkg (pkg.name)}
				{@render packageChip(pkg)}
			{/each}
		{/if}
	</div>
{/snippet}

<Card.Root>
	<Card.Header>
		<Card.Title class="font-bold">{t(meta.titleKey)}</Card.Title>
		<Card.Description class="text-xs">{t(meta.descriptionKey)}</Card.Description>
	</Card.Header>
	<Card.Content class="flex flex-col gap-4">
		{@render introSection(t('features.playground.intro.scenario'), scenario)}
		{@render introSection(t('features.playground.intro.dependencies'), dependencies)}
	</Card.Content>
	<Card.Footer class="flex flex-wrap items-center gap-2 border-t pt-4">
		<Button
			variant="ghost"
			size="sm"
			href={sourceUrl(meta.source)}
			target="_blank"
			rel="noopener noreferrer"
		>
			<FileCode2 data-icon="inline-start" />
			{t('features.playground.intro.viewSource')}
			<ExternalLink data-icon="inline-end" />
		</Button>
		{#if meta.usedIn?.length}
			<div class="ml-auto flex flex-wrap items-center gap-2">
				<span class="text-xs text-muted-foreground">
					{t('features.playground.intro.usedIn')}
				</span>
				{#each meta.usedIn as item (item.to)}
					<Button size="sm" variant="secondary" onclick={() => void goto(item.to)}>
						{t(item.labelKey)}
						<ArrowUpRight data-icon="inline-end" />
					</Button>
				{/each}
			</div>
		{/if}
	</Card.Footer>
</Card.Root>
