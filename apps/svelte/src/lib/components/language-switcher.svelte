<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import Languages from '@lucide/svelte/icons/languages';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as DropdownMenu from '#lib/components/ui/dropdown-menu/index.js';
	import { t, type Language } from '#lib/i18n/index.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';

	const LANGUAGE_OPTIONS: readonly { labelKey: string; value: Language }[] = [
		{ labelKey: 'common.language.zhCN', value: 'zh-CN' },
		{ labelKey: 'common.language.en', value: 'en' }
	];
</script>

<DropdownMenu.Root>
	<DropdownMenu.Trigger>
		{#snippet child({ props })}
			<!-- 与顶栏其它图标按钮一致：shadcn Button ghost + icon-sm（对齐 React LanguageSwitcher） -->
			<Button {...props} variant="ghost" size="icon-sm" aria-label={t('common.language.switch')}>
				<Languages class="size-4" />
			</Button>
		{/snippet}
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
