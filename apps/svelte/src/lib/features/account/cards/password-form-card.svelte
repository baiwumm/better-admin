<script lang="ts">
	import { toast } from 'svelte-sonner';
	import {
		getAccountErrorMessage,
		updateAccountPassword
	} from '../account-api.js';
	import PasswordField from '#lib/components/common/password-field.svelte';
	import PasswordStrength from '#lib/components/common/password-strength.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { getPasswordError } from '#lib/password-validation.js';
	import { authStore } from '#lib/stores/auth-store.svelte.js';
	import { t } from '#lib/i18n/index.js';

	/**
	 * 密码卡：成功后端全端强制下线（tokenVersion+1），前端清会话跳登录页。
	 * 新密码按密码策略预检（含「不能包含本人用户名」），PASSWORD_SAME_AS_OLD 由后端兜底。
	 */
	const formId = $props.id();
	const username = $derived(authStore.user?.username);

	let isPending = $state(false);
	let currentPassword = $state('');
	let newPassword = $state('');
	let confirmPassword = $state('');
	let errors = $state<Record<string, string>>({});

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (isPending) return;

		const next: Record<string, string> = {};

		if (!currentPassword) next.currentPassword = 'required';
		const passwordError = getPasswordError(newPassword, username);

		if (passwordError) next.newPassword = passwordError;
		if (newPassword !== confirmPassword) next.confirmPassword = 'mismatch';
		if (Object.keys(next).length > 0) {
			errors = next;

			return;
		}

		errors = {};
		isPending = true;

		const promise = (async () => {
			await updateAccountPassword({ currentPassword, newPassword });

			toast.success(t('features.account.password.updateSuccess'));
			authStore.clearSession();
			window.location.assign('/sign-in');
		})();

		void promise.then(
			() => {
				isPending = false;
			},
			(error: unknown) => {
				isPending = false;
				toast.error(getAccountErrorMessage(error));
			}
		);
	}
</script>

<Card.Root>
	<Card.Header>
		<Card.Title class="font-bold">{t('features.account.password.title')}</Card.Title>
		<Card.Description class="text-xs">
			{t('features.account.password.description')}
		</Card.Description>
	</Card.Header>
	<Card.Content>
		<form id={formId} class="flex flex-col gap-4" novalidate onsubmit={handleSubmit}>
			<PasswordField
				label={t('features.account.currentPassword')}
				placeholder={t('features.account.currentPasswordPlaceholder')}
				autoComplete="current-password"
				error={errors.currentPassword
					? t('features.account.currentPasswordRequired')
					: undefined}
				bind:value={currentPassword}
			/>
			<div class="flex flex-col gap-1">
				<PasswordField
					label={t('features.account.password.newPassword')}
					placeholder={t('features.account.password.newPasswordPlaceholder')}
					description={t('features.account.password.newPasswordHint')}
					error={errors.newPassword
						? t(`features.account.password.new.${errors.newPassword}`)
						: undefined}
					bind:value={newPassword}
				/>
				<PasswordStrength password={newPassword} />
			</div>
			<PasswordField
				label={t('features.account.password.confirmPassword')}
				placeholder={t('features.account.password.confirmPasswordPlaceholder')}
				error={errors.confirmPassword
					? t('features.account.password.confirmPasswordMismatch')
					: undefined}
				bind:value={confirmPassword}
			/>
		</form>
	</Card.Content>
	<Card.Footer class="justify-end border-t">
		<Button type="submit" form={formId} size="sm" disabled={isPending}>
			{#if isPending}
				<Spinner class="size-4" />
				{t('features.account.password.updating')}
			{:else}
				{t('features.account.password.update')}
			{/if}
		</Button>
	</Card.Footer>
</Card.Root>
