<script lang="ts">
	import { t } from '#lib/i18n/index.js';
	import { ENV } from '#lib/env.js';
	import { authStore } from '#lib/stores/auth-store.svelte.js';

	const displayName = $derived(
		authStore.user?.displayName ?? authStore.user?.username ?? ''
	);
</script>

<div class="flex flex-col gap-4">
	<div class="rounded-xl border border-border bg-card p-6 text-card-foreground">
		<h1 class="text-xl font-semibold">
			{t('menu.pageTitle.console')} · {ENV.appName}
		</h1>
		<p class="mt-2 text-sm text-muted-foreground">{ENV.appDesc}</p>
		{#if displayName}
			<p class="mt-4 text-sm text-muted-foreground">
				{t('auth.signIn.demoWelcome', { name: displayName })}
			</p>
		{/if}
	</div>
</div>
