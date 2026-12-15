<script lang="ts">
	import ShieldAlert from '@lucide/svelte/icons/shield-alert';
	import ResultPage from '#lib/components/result-page.svelte';
	import { t } from '#lib/i18n/index.js';

	let { variant = 'fullscreen' }: { variant?: 'fullscreen' | 'embedded' } = $props();
</script>

<ResultPage
	description={t('errors.forbidden.description')}
	title={t('errors.forbidden.title')}
	{variant}
>
	{#snippet icon()}
		<ShieldAlert />
	{/snippet}
</ResultPage>
