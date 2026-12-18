<script lang="ts">
	import type { AccountProfile } from '#lib/api-types.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { t } from '#lib/i18n/index.js';
	import { formatDateTime } from '#lib/format-date.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';

	/** 只读账号信息卡：角色 / 状态 / 注册时间 / 最近登录。 */
	let { profile }: { profile: AccountProfile } = $props();
</script>

<Card.Root>
	<Card.Header>
		<Card.Title class="font-bold">{t('features.account.info.title')}</Card.Title>
		<Card.Description class="text-xs">
			{t('features.account.info.description')}
		</Card.Description>
	</Card.Header>
	<Card.Content class="flex flex-col gap-3">
		<div class="flex flex-wrap items-center justify-between gap-2">
			<span class="text-sm text-muted-foreground">{t('features.account.info.roles')}</span>
			{#if profile.roles.length > 0}
				<span class="flex flex-wrap items-center gap-1">
					{#each profile.roles as role (role.id)}
						<Badge variant="secondary">{role.name}</Badge>
					{/each}
				</span>
			{:else}
				<span class="text-sm text-muted-foreground">{t('features.account.info.noRole')}</span>
			{/if}
		</div>
		<div class="flex flex-wrap items-center justify-between gap-2">
			<span class="text-sm text-muted-foreground">{t('features.account.info.status')}</span>
			<Badge variant={profile.status === 'active' ? 'secondary' : 'destructive'}>
				{t(
					profile.status === 'active'
						? 'features.account.info.statusActive'
						: 'features.account.info.statusDisabled'
				)}
			</Badge>
		</div>
		<div class="flex flex-wrap items-center justify-between gap-2">
			<span class="text-sm text-muted-foreground">{t('features.account.info.createdAt')}</span>
			<span class="text-sm text-muted-foreground">
				{formatDateTime(profile.createdAt, languageStore.language)}
			</span>
		</div>
		<div class="flex flex-wrap items-center justify-between gap-2">
			<span class="text-sm text-muted-foreground">{t('features.account.info.lastLoginAt')}</span>
			<span class="text-sm text-muted-foreground">
				{profile.lastLoginAt
					? formatDateTime(profile.lastLoginAt, languageStore.language)
					: t('features.account.info.never')}
			</span>
		</div>
	</Card.Content>
</Card.Root>
