<script lang="ts">
	import ServerCrash from '@lucide/svelte/icons/server-crash';
	import { goto } from '$app/navigation';
	import { Button } from '#lib/components/ui/button/index.js';
	import ResultPage from '#lib/components/result-page.svelte';
	import { t } from '#lib/i18n/index.js';

	let { variant = 'fullscreen' }: { variant?: 'fullscreen' | 'embedded' } = $props();
</script>

<ResultPage
	description={t('errors.serverError.description')}
	title={t('errors.serverError.title')}
	{variant}
>
	{#snippet icon()}
		<ServerCrash />
	{/snippet}
	{#snippet extra()}
		<Button onclick={() => window.location.reload()}>{t('common.retry')}</Button>
		<Button variant="outline" onclick={() => void goto('/')}>{t('common.backHome')}</Button>
	{/snippet}
</ResultPage>
