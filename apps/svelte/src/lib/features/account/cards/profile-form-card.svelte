<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { untrack } from 'svelte';
	import type { AccountProfile } from '#lib/api-types.js';
	import {
		getAccountErrorMessage,
		updateAccountProfile,
		type OnAccountProfileSaved
	} from '../account-api.js';
	import TagInput from '#lib/components/common/tag-input.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as InputGroup from '#lib/components/ui/input-group/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { t } from '#lib/i18n/index.js';

	const DISPLAY_NAME_MAX_LENGTH = 50;
	const PHONE_MAX_LENGTH = 11;
	const PHONE_PATTERN = /^1[3-9]\d{9}$/;

	/** 基本信息卡：username 只读，displayName / phone / tags 可编辑。 */
	let {
		profile,
		onSaved
	}: {
		profile: AccountProfile;
		onSaved: OnAccountProfileSaved;
	} = $props();

	const formId = $props.id();
	let isPending = $state(false);
	let displayName = $state(untrack(() => profile.displayName));
	let phone = $state(untrack(() => profile.phone ?? ''));
	let tags = $state<string[]>(untrack(() => [...profile.tags]));
	let errors = $state<Record<string, string>>({});

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (isPending) return;

		const next: Record<string, string> = {};

		if (!displayName.trim() || displayName.trim().length > DISPLAY_NAME_MAX_LENGTH) {
			next.displayName = 'invalid';
		}
		if (phone.trim() !== '' && !PHONE_PATTERN.test(phone.trim())) {
			next.phone = 'invalid';
		}
		if (Object.keys(next).length > 0) {
			errors = next;

			return;
		}

		errors = {};
		isPending = true;

		const promise = (async () => {
			const updated = await updateAccountProfile({
				displayName: displayName.trim(),
				phone: phone.trim() ? phone.trim() : null,
				tags
			});

			toast.success(t('features.account.profile.saveSuccess'));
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
		<Card.Title class="font-bold">{t('features.account.profile.title')}</Card.Title>
		<Card.Description class="text-xs">
			{t('features.account.profile.description')}
		</Card.Description>
	</Card.Header>
	<Card.Content>
		<form id={formId} class="flex flex-col gap-4" novalidate onsubmit={handleSubmit}>
			<Field.FieldGroup class="gap-4">
				<Field.Field>
					<Field.FieldLabel for={`${formId}-username`}>
						{t('features.account.profile.username')}
					</Field.FieldLabel>
					<InputGroup.Root>
						<InputGroup.Input
							id={`${formId}-username`}
							value={profile.username}
							disabled
							readonly
						/>
					</InputGroup.Root>
					<Field.Description>
						{t('features.account.profile.usernameHint')}
					</Field.Description>
				</Field.Field>

				<Field.Field data-invalid={Boolean(errors.displayName)}>
					<Field.FieldLabel for={`${formId}-displayName`}>
						{t('features.account.profile.displayName')}
					</Field.FieldLabel>
					<InputGroup.Root>
						<InputGroup.Input
							id={`${formId}-displayName`}
							maxlength={DISPLAY_NAME_MAX_LENGTH}
							placeholder={t('features.account.profile.displayNamePlaceholder')}
							aria-invalid={Boolean(errors.displayName)}
							bind:value={displayName}
						/>
						<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
							{displayName.length}/{DISPLAY_NAME_MAX_LENGTH}
						</InputGroup.Addon>
					</InputGroup.Root>
					{#if errors.displayName}
						<Field.Error>{t('features.account.profile.displayNameInvalid')}</Field.Error>
					{/if}
				</Field.Field>

				<Field.Field data-invalid={Boolean(errors.phone)}>
					<Field.FieldLabel for={`${formId}-phone`}>
						{t('features.account.profile.phone')}
					</Field.FieldLabel>
					<InputGroup.Root>
						<InputGroup.Input
							id={`${formId}-phone`}
							type="tel"
							inputmode="tel"
							maxlength={PHONE_MAX_LENGTH}
							placeholder={t('features.account.profile.phonePlaceholder')}
							aria-invalid={Boolean(errors.phone)}
							bind:value={phone}
						/>
					</InputGroup.Root>
					{#if errors.phone}
						<Field.Error>{t('features.account.profile.phoneInvalid')}</Field.Error>
					{/if}
				</Field.Field>

				<TagInput
					label={t('features.account.tags.label')}
					placeholder={t('features.account.tags.placeholder')}
					disabled={isPending}
					bind:value={tags}
				/>
			</Field.FieldGroup>
		</form>
	</Card.Content>
	<Card.Footer class="justify-end border-t">
		<Button type="submit" form={formId} size="sm" disabled={isPending}>
			{#if isPending}
				<Spinner data-icon="inline-start" />
				{t('features.account.profile.saving')}
			{:else}
				{t('features.account.profile.save')}
			{/if}
		</Button>
	</Card.Footer>
</Card.Root>
