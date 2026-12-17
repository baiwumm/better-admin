<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { untrack } from 'svelte';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import type { AccountProfile } from '#lib/api-types.js';
	import {
		getAccountErrorMessage,
		updateAccountProfile,
		type OnAccountProfileSaved
	} from '../account-api.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as InputGroup from '#lib/components/ui/input-group/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { t } from '#lib/i18n/index.js';

	const WEBSITE_PATTERN = /^(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,63}(?::\d{1,5})?(?:\/\S*)?$/;
	const GITHUB_PATTERN = /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$/;
	const X_PATTERN = /^[a-zA-Z0-9_]{4,15}$/;

	const stripWebsite = (value: string) => value.replace(/^https?:\/\//i, '');
	const stripGithub = (value: string) =>
		value.replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '');
	const stripX = (value: string) =>
		value.replace(/^(?:https?:\/\/)?(?:www\.)?(?:x|twitter)\.com\//i, '');

	type LinkFieldKey = 'website' | 'githubUsername' | 'xUsername';

	/** 个人链接卡：固定协议/平台前缀的输入框，存裸值（域名 / 用户名）。 */
	let {
		profile,
		onSaved
	}: {
		profile: AccountProfile;
		onSaved: OnAccountProfileSaved;
	} = $props();

	const formId = $props.id();
	let isPending = $state(false);
	let links = $state<Record<LinkFieldKey, string>>(
		untrack(() => ({
			website: profile.website ?? '',
			githubUsername: profile.githubUsername ?? '',
			xUsername: profile.xUsername ?? ''
		}))
	);
	let errors = $state<Record<string, string>>({});

	const linkFields = $derived([
		{
			key: 'website' as const,
			label: t('features.account.links.website'),
			prefix: 'https://',
			placeholder: 'baidu.com',
			errorKey: 'websiteInvalid',
			maxLength: 255,
			strip: stripWebsite,
			pattern: WEBSITE_PATTERN
		},
		{
			key: 'githubUsername' as const,
			label: t('features.account.links.github'),
			prefix: 'https://github.com/',
			placeholder: 'baiwumm',
			errorKey: 'githubInvalid',
			maxLength: 60,
			strip: stripGithub,
			pattern: GITHUB_PATTERN
		},
		{
			key: 'xUsername' as const,
			label: t('features.account.links.x'),
			prefix: 'https://x.com/',
			placeholder: 'baiwumm',
			errorKey: 'xInvalid',
			maxLength: 40,
			strip: stripX,
			pattern: X_PATTERN
		}
	]);

	function previewUrl(field: (typeof linkFields)[number]): string | null {
		const bare = field.strip((links[field.key] ?? '').trim());

		return bare === '' ? null : `${field.prefix}${bare}`;
	}

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (isPending) return;

		const next: Record<string, string> = {};
		const payload: Partial<Record<LinkFieldKey, string | null>> = {};

		for (const field of linkFields) {
			const bare = field.strip((links[field.key] ?? '').trim());

			if (bare !== '' && !field.pattern.test(bare)) {
				next[field.key] = 'invalid';
			}
			payload[field.key] = bare === '' ? null : bare;
		}

		if (Object.keys(next).length > 0) {
			errors = next;

			return;
		}

		errors = {};
		isPending = true;

		const promise = (async () => {
			const updated = await updateAccountProfile({
				website: payload.website ?? null,
				githubUsername: payload.githubUsername ?? null,
				xUsername: payload.xUsername ?? null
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
		<Card.Title class="font-bold">{t('features.account.links.title')}</Card.Title>
		<Card.Description class="text-xs">
			{t('features.account.links.description')}
		</Card.Description>
	</Card.Header>
	<Card.Content>
		<form id={formId} class="flex flex-col gap-4" novalidate onsubmit={handleSubmit}>
			<Field.FieldGroup class="gap-4">
				{#each linkFields as field (field.key)}
					{@const url = previewUrl(field)}
					<Field.Field data-invalid={Boolean(errors[field.key])}>
						<Field.FieldLabel for={`${formId}-${field.key}`}>{field.label}</Field.FieldLabel>
						<InputGroup.Root>
							<InputGroup.Addon class="text-muted-foreground">{field.prefix}</InputGroup.Addon>
							<InputGroup.Input
								id={`${formId}-${field.key}`}
								maxlength={field.maxLength}
								placeholder={field.placeholder}
								aria-invalid={Boolean(errors[field.key])}
								bind:value={links[field.key]}
							/>
							<InputGroup.Addon align="inline-end">
								<Button
									type="button"
									variant="ghost"
									size="icon-xs"
									aria-label={t('features.account.links.open')}
									disabled={url === null}
									onclick={() => {
										if (url) window.open(url, '_blank', 'noopener,noreferrer');
									}}
								>
									<ExternalLink />
								</Button>
							</InputGroup.Addon>
						</InputGroup.Root>
						{#if errors[field.key]}
							<Field.Error>{t(`features.account.links.${field.errorKey}`)}</Field.Error>
						{/if}
					</Field.Field>
				{/each}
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
