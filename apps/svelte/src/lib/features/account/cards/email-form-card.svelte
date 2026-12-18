<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { untrack } from 'svelte';
	import type { AccountProfile } from '#lib/api-types.js';
	import {
		getAccountErrorMessage,
		updateAccountEmail,
		type OnAccountProfileSaved
	} from '../account-api.js';
	import PasswordField from '#lib/components/common/password-field.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { t } from '#lib/i18n/index.js';

	const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

	/** 邮箱卡：新邮箱 + 当前密码确认（唯一性由后端校验，冲突 409）。 */
	let {
		profile,
		onSaved
	}: {
		profile: AccountProfile;
		onSaved: OnAccountProfileSaved;
	} = $props();

	const formId = $props.id();
	let isPending = $state(false);
	let email = $state(untrack(() => profile.email));
	let currentPassword = $state('');
	let errors = $state<Record<string, string>>({});

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (isPending) return;

		const next: Record<string, string> = {};

		if (!EMAIL_PATTERN.test(email.trim()) || email.trim().length > 254) {
			next.email = 'invalid';
		}
		if (!currentPassword) next.currentPassword = 'invalid';
		if (Object.keys(next).length > 0) {
			errors = next;

			return;
		}

		errors = {};
		isPending = true;

		const promise = (async () => {
			const updated = await updateAccountEmail({
				email: email.trim(),
				currentPassword
			});

			toast.success(t('features.account.email.updateSuccess'));
			currentPassword = '';
			onSaved(updated);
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
		<Card.Title class="font-bold">{t('features.account.email.title')}</Card.Title>
		<Card.Description class="text-xs">
			{t('features.account.email.description')}
		</Card.Description>
	</Card.Header>
	<Card.Content>
		<form id={formId} class="flex flex-col gap-4" novalidate onsubmit={handleSubmit}>
			<Field.FieldGroup class="gap-4">
				<Field.Field data-invalid={Boolean(errors.email)}>
					<Field.FieldLabel for={`${formId}-email`}>
						{t('features.account.email.newEmail')}
					</Field.FieldLabel>
					<Input
						id={`${formId}-email`}
						type="email"
						autocomplete="email"
						maxlength={254}
						placeholder={t('features.account.email.emailPlaceholder')}
						aria-invalid={Boolean(errors.email)}
						bind:value={email}
					/>
					{#if errors.email}
						<Field.Error>{t('features.account.email.emailInvalid')}</Field.Error>
					{/if}
				</Field.Field>

				<PasswordField
					label={t('features.account.currentPassword')}
					placeholder={t('features.account.currentPasswordPlaceholder')}
					autoComplete="current-password"
					error={errors.currentPassword ? t('features.account.currentPasswordRequired') : undefined}
					bind:value={currentPassword}
				/>
			</Field.FieldGroup>
		</form>
	</Card.Content>
	<Card.Footer class="justify-end border-t">
		<Button type="submit" form={formId} size="sm" disabled={isPending}>
			{#if isPending}
				<Spinner data-icon="inline-start" />
				{t('features.account.email.updating')}
			{:else}
				{t('features.account.email.update')}
			{/if}
		</Button>
	</Card.Footer>
</Card.Root>
