<script lang="ts">
	import CircleSlash from '@lucide/svelte/icons/circle-slash';
	import * as Empty from '#lib/components/ui/empty/index.js';
	import { t } from '#lib/i18n/index.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';

	/**
	 * Playground 不支持提示页（Svelte 端专用占位）：
	 * 依赖无 Svelte 包的演示页面（当前仅 react-okr-tree）保留共用菜单与路由，仅展示提示文案。
	 * 文案放在本组件内而不新增语言包 key，避免改动其他端的语言文件与 check-locales。
	 */
	let { titleKey, plugin }: { titleKey: string; plugin: string } = $props();

	const UNSUPPORTED_TEXT = {
		'zh-CN': (name: string) => `当前插件 ${name} 不支持 Svelte，暂不提供交互演示。`,
		en: (name: string) =>
			`This plugin ${name} does not support Svelte yet, so no interactive demo is available.`
	} as const;

	const description = $derived(UNSUPPORTED_TEXT[languageStore.language](plugin));
</script>

<div class="flex min-h-[60vh] items-center justify-center">
	<Empty.Root class="border-0 p-0">
		<Empty.Header>
			<Empty.Media variant="icon">
				<CircleSlash />
			</Empty.Media>
			<Empty.Title>{t(titleKey)}</Empty.Title>
			<Empty.Description class="max-w-md">{description}</Empty.Description>
		</Empty.Header>
	</Empty.Root>
</div>
