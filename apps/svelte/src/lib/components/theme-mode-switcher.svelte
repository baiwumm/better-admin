<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Monitor from '@lucide/svelte/icons/monitor';
	import Moon from '@lucide/svelte/icons/moon';
	import Sun from '@lucide/svelte/icons/sun';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { t } from '#lib/i18n/index.js';
	import { designTheme } from '#lib/stores/design-theme-store.svelte.js';
	import type { ThemeMode } from '#lib/themes/design-theme.js';

	const MODE_OPTIONS: { value: ThemeMode; labelKey: string }[] = [
		{ value: 'system', labelKey: 'layout.prefs.themeMode.system' },
		{ value: 'light', labelKey: 'layout.prefs.themeMode.light' },
		{ value: 'dark', labelKey: 'layout.prefs.themeMode.dark' }
	];

	const current = $derived(designTheme.themeMode);
	const CurrentIcon = $derived(current === 'dark' ? Moon : current === 'light' ? Sun : Monitor);
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger
		aria-label={t('layout.prefs.themeMode.label')}
		class="inline-flex size-8 items-center justify-center rounded-md hover:bg-muted"
	>
		<CurrentIcon />
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="end" class="min-w-40">
		<DropdownMenu.Group>
			<DropdownMenu.Label>{t('layout.prefs.themeMode.label')}</DropdownMenu.Label>
			{#each MODE_OPTIONS as option (option.value)}
				<DropdownMenu.Item
					onSelect={() => designTheme.setThemeMode(option.value)}
					class="justify-between"
					data-testid={`theme-mode-${option.value}`}
				>
					{t(option.labelKey)}
					{#if current === option.value}
						<Check />
					{/if}
				</DropdownMenu.Item>
			{/each}
		</DropdownMenu.Group>
	</DropdownMenu.Content>
</DropdownMenu.Root>
