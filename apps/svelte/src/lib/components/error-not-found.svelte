<script lang="ts">
	import FileQuestion from '@lucide/svelte/icons/file-question';
	import ResultPage from '#lib/components/result-page.svelte';
	import { t } from '#lib/i18n/index.js';

	let { variant = 'fullscreen' }: { variant?: 'fullscreen' | 'embedded' } = $props();
</script>

<ResultPage
	description={t('errors.notFound.description')}
	title={t('errors.notFound.title')}
	{variant}
>
	{#snippet icon()}
		<FileQuestion />
	{/snippet}
</ResultPage>
