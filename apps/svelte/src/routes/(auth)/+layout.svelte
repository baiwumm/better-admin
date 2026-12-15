<script lang="ts">
	import { mode } from 'mode-watcher';
	import LanguageSwitcher from '#lib/components/language-switcher.svelte';
	import ThemeModeSwitcher from '#lib/components/theme-mode-switcher.svelte';
	import { t } from '#lib/i18n/index.js';
	import { ENV } from '#lib/env.js';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	const BRAND_CHIPS = [
		'auth.brand.chip.stacks',
		'auth.brand.chip.rbac',
		'auth.brand.chip.storage',
		'auth.brand.chip.deploy'
	] as const;
</script>

<div class="relative flex min-h-svh w-full flex-col overflow-hidden bg-background text-foreground">
	<div class="absolute top-4 right-4 z-30 flex items-center gap-2">
		<LanguageSwitcher />
		<ThemeModeSwitcher />
	</div>

	<div class="grid min-h-0 flex-1 grid-rows-[auto_1fr] lg:grid-cols-2 lg:grid-rows-1">
		<aside class="relative flex min-h-0 w-full flex-col justify-between gap-6 p-6 sm:p-8 lg:p-12">
			<div class="relative z-10 flex items-center gap-2.5">
				<img
					alt={ENV.appName}
					class="size-8 rounded-lg shadow-sm lg:size-9"
					src={mode.current === 'dark' ? '/logo-dark.svg' : '/logo.svg'}
				/>
				<h2 class="text-base font-semibold tracking-tight">{ENV.appName}</h2>
			</div>

			<div class="relative z-10 hidden flex-1 flex-col justify-center py-8 lg:flex">
				<h1 class="text-3xl leading-tight font-bold tracking-tight sm:text-4xl">
					{t('auth.brand.slogan')}
				</h1>
				<p class="mt-4 text-sm text-muted-foreground">{t('auth.brand.description')}</p>
				<p class="mt-2 max-w-md text-sm text-muted-foreground">
					{t('auth.brand.sloganDetail')}
				</p>

				<div class="mt-8 flex flex-wrap gap-2">
					{#each BRAND_CHIPS as labelKey (labelKey)}
						<span
							class="inline-flex items-center rounded-full border border-border bg-muted/50 px-2.5 py-0.5 text-xs font-medium text-muted-foreground"
						>
							{t(labelKey)}
						</span>
					{/each}
				</div>
			</div>

			<div class="relative z-10 hidden items-center gap-2 text-xs text-muted-foreground lg:flex">
				<span>{t('auth.brand.security')}</span>
			</div>
		</aside>

		<main class="relative flex min-h-0 w-full flex-col p-6 sm:p-8 lg:p-12">
			<div class="relative z-10 flex flex-1 items-center justify-center">
				{@render children()}
			</div>

			<p class="relative z-10 mt-4 hidden text-center text-xs text-muted-foreground lg:block">
				© {new Date().getFullYear()} by
				<a
					class="underline-offset-2 transition-colors hover:text-foreground hover:underline"
					href={ENV.ownerUrl}
					rel="noreferrer"
					target="_blank"
				>
					{ENV.ownerName}
				</a>
				. All rights reserved.
			</p>
		</main>
	</div>

	<footer class="relative z-10 pb-4 text-center text-xs text-muted-foreground lg:hidden">
		© {new Date().getFullYear()}
		<a
			class="underline-offset-2 transition-colors hover:text-foreground hover:underline"
			href={ENV.ownerUrl}
			rel="noreferrer"
			target="_blank"
		>
			{ENV.ownerName}
		</a>
		. All rights reserved.
	</footer>
</div>
