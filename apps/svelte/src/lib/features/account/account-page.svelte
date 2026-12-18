<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { onDestroy } from 'svelte';
	import { fromStore } from 'svelte/store';
	import ShieldCheck from '@lucide/svelte/icons/shield-check';
	import User from '@lucide/svelte/icons/user';
	import type { AccountProfile } from '#lib/api-types.js';
	import {
		ACCOUNT_PROFILE_QUERY_KEY,
		fetchAccountProfile,
		type OnAccountProfileSaved
	} from './account-api.js';
	import AvatarCropDialog from './avatar-crop-dialog.svelte';
	import AccountInfoCard from './cards/account-info-card.svelte';
	import AvatarCard from './cards/avatar-card.svelte';
	import EmailFormCard from './cards/email-form-card.svelte';
	import PasswordFormCard from './cards/password-form-card.svelte';
	import ProfileFormCard from './cards/profile-form-card.svelte';
	import ProfileLinksCard from './cards/profile-links-card.svelte';
	import ErrorContent from '#lib/components/common/error-content.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import * as Tabs from '#lib/components/ui/tabs/index.js';
	import { authStore } from '#lib/stores/auth-store.svelte.js';
	import { queryClient } from '#lib/query-client.js';
	import { t } from '#lib/i18n/index.js';

	/**
	 * 我的账户页（对齐 React 端 AccountPage）：
	 * Account Tab：头像 → 基本信息 → 个人链接 → 账号信息；
	 * Security Tab：修改邮箱 → 修改密码（成功后清会话跳登录）。
	 */
	let activeTab = $state('account');
	let cropOpen = $state(false);
	let imageSrc = $state<string | null>(null);

	const profileQuery = createQuery({
		queryKey: ACCOUNT_PROFILE_QUERY_KEY,
		queryFn: fetchAccountProfile
	});
	const profileState = fromStore(profileQuery);
	const profile = $derived<AccountProfile | null>(profileState.current.data ?? null);

	// 裁剪弹窗关闭后释放预览 objectURL
	$effect(() => {
		if (!cropOpen && imageSrc) {
			URL.revokeObjectURL(imageSrc);
			imageSrc = null;
		}
	});

	// 弹窗仍打开时离开路由（页面卸载）也释放 objectURL，避免内存泄漏
	onDestroy(() => {
		if (imageSrc) URL.revokeObjectURL(imageSrc);
	});

	function applyProfileUpdate(updated: AccountProfile) {
		queryClient.setQueryData(ACCOUNT_PROFILE_QUERY_KEY, updated);
		const authUser = authStore.user;

		if (authUser) {
			authStore.setUser({
				...authUser,
				displayName: updated.displayName,
				email: updated.email,
				avatar: updated.avatar,
				phone: updated.phone,
				tags: updated.tags,
				website: updated.website,
				githubUsername: updated.githubUsername,
				xUsername: updated.xUsername
			});
		}
	}

	const onSaved: OnAccountProfileSaved = (updated) => applyProfileUpdate(updated);

	function handlePickImage(file: File) {
		if (imageSrc) URL.revokeObjectURL(imageSrc);
		imageSrc = URL.createObjectURL(file);
		cropOpen = true;
	}
</script>

{#if profileState.current.isLoading}
	<div class="mx-auto flex w-full max-w-2xl flex-col gap-4">
		<div class="grid grid-cols-2 gap-4">
			<Skeleton class="h-9 rounded-full" />
			<Skeleton class="h-9 rounded-full" />
		</div>
		<div class="flex flex-col gap-4 rounded-xl border border-border bg-card p-6">
			<Skeleton class="mb-2 h-5 w-20" />
			<div class="flex items-center gap-4">
				<Skeleton class="size-12 shrink-0 rounded-full" />
				<Skeleton class="h-8 w-24" />
			</div>
		</div>
		<div class="flex flex-col gap-5 rounded-xl border border-border bg-card p-6">
			<Skeleton class="h-5 w-24" />
			{#each [0, 1, 2, 3] as index (index)}
				<div class="flex flex-col gap-2">
					<Skeleton class="h-4 w-16" />
					<Skeleton class="h-9 w-full" />
				</div>
			{/each}
		</div>
	</div>
{:else if profileState.current.isError || !profile}
	<ErrorContent
		title={t('features.account.loadError')}
		description={profileState.current.error instanceof Error
			? profileState.current.error.message
			: undefined}
		action={retryAction}
	/>
{:else}
	<div class="mx-auto w-full max-w-2xl">
		<Tabs.Root bind:value={activeTab}>
			<Tabs.List aria-label={t('features.account.tabs.label')} class="grid w-full grid-cols-2">
				<Tabs.Trigger value="account">
					<User class="size-4" />
					{t('features.account.tabs.account')}
				</Tabs.Trigger>
				<Tabs.Trigger value="security">
					<ShieldCheck class="size-4" />
					{t('features.account.tabs.security')}
				</Tabs.Trigger>
			</Tabs.List>

			<Tabs.Content value="account" class="flex flex-col gap-4 pt-4">
				<AvatarCard {profile} {onSaved} onPickImage={handlePickImage} />
				{#key profile.updatedAt}
					<ProfileFormCard {profile} {onSaved} />
					<ProfileLinksCard {profile} {onSaved} />
				{/key}
				<AccountInfoCard {profile} />
			</Tabs.Content>

			<Tabs.Content value="security" class="flex flex-col gap-4 pt-4">
				{#key profile.updatedAt}
					<EmailFormCard {profile} {onSaved} />
				{/key}
				<PasswordFormCard />
			</Tabs.Content>
		</Tabs.Root>

		<AvatarCropDialog
			bind:open={cropOpen}
			{imageSrc}
			onUploaded={(avatar: string) => applyProfileUpdate({ ...profile, avatar })}
		/>
	</div>
{/if}

{#snippet retryAction()}
	<Button size="sm" variant="secondary" onclick={() => void profileState.current.refetch()}>
		{t('common.retry')}
	</Button>
{/snippet}
