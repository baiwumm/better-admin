<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Languages from '@lucide/svelte/icons/languages';
		import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { t, type Language } from '#lib/i18n/index.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';

	const LANGUAGE_OPTIONS: readonly { labelKey: string; value: Language }[] = [
		{ labelKey: 'common.language.zhCN', value: 'zh-CN' },
		{ labelKey: 'common.language.en', value: 'en' }
	];
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger
		aria-label={t('common.language.switch')}
		class="inline-flex size-8 items-center justify-center rounded-md hover:bg-muted"
	>
		<Languages />
	</DropdownMenu.Trigger>
	<DropdownMenu.Content align="end" class="min-w-40">
		<DropdownMenu.Group>
			<DropdownMenu.Label>{t('common.language.choose')}</DropdownMenu.Label>
			{#each LANGUAGE_OPTIONS as option (option.value)}
				<DropdownMenu.Item
					onSelect={() => languageStore.setLanguage(option.value)}
					class="justify-between"
				>
					{t(option.labelKey)}
					{#if languageStore.language === option.value}
						<Check />
					{/if}
				</DropdownMenu.Item>
			{/each}
		</DropdownMenu.Group>
	</DropdownMenu.Content>
</DropdownMenu.Root>
