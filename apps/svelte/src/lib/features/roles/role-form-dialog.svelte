<script lang="ts">
	import { z } from 'zod';
	import { toast } from 'svelte-sonner';
	import type { Role } from '#lib/api-types.js';
	import { createRole, getRoleErrorMessage, updateRole } from './role-api.js';
	import { DICT_TYPE_CODE_PATTERN, SUPER_ADMIN_ROLE_CODE } from '#lib/constants.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as InputGroup from '#lib/components/ui/input-group/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import SortField from '#lib/components/common/sort-field.svelte';
	import { t } from '#lib/i18n/index.js';

	type RoleFormMode = 'create' | 'edit';

	const CODE_MAX_LENGTH = 50;
	const NAME_MAX_LENGTH = 20;
	const DESC_MAX_LENGTH = 200;

	const roleFormSchema = z.object({
		code: z.string().trim().min(1).max(CODE_MAX_LENGTH).regex(DICT_TYPE_CODE_PATTERN),
		name: z.string().trim().min(1).max(NAME_MAX_LENGTH),
		description: z.string().trim().max(DESC_MAX_LENGTH)
	});

	let {
		open = $bindable(false),
		mode,
		role,
		onSaved
	}: {
		open?: boolean;
		mode: RoleFormMode;
		role: Role | null;
		onSaved: () => void;
	} = $props();

	const formId = $props.id();
	let isPending = $state(false);
	let code = $state('');
	let name = $state('');
	let description = $state('');
	let sort = $state(0);
	let enabled = $state(true);
	let errors = $state<Record<string, string>>({});

	const isEdit = $derived(mode === 'edit');
	const isSuperAdmin = $derived(isEdit && role?.code === SUPER_ADMIN_ROLE_CODE);

	$effect(() => {
		if (!open) return;

		code = role?.code ?? '';
		name = role?.name ?? '';
		description = role?.description ?? '';
		sort = role?.sort ?? 0;
		enabled = role?.enabled ?? true;
		errors = {};
		isPending = false;
	});

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (isPending) return;

		const parsed = roleFormSchema.safeParse({ code, name, description });

		if (!parsed.success) {
			const next: Record<string, string> = {};

			for (const issue of parsed.error.issues) {
				const field = String(issue.path[0] ?? '');

				if (field && !next[field]) next[field] = issue.message;
			}

			errors = next;

			return;
		}

		errors = {};
		isPending = true;

		const values = parsed.data;
		const normalizedSort = Math.min(999, Math.max(0, Math.trunc(Number(sort) || 0)));
		const input = {
			name: values.name,
			description: values.description || undefined,
			sort: normalizedSort,
			enabled
		};
		const promise = (async () => {
			const saved = isEdit
				? await updateRole(role!.id, input)
				: await createRole({ code: values.code, ...input });

			onSaved();
			open = false;

			return saved;
		})();

		toast.promise(promise, {
			loading: t('features.roles.form.saving'),
			success: t(
				isEdit ? 'features.roles.message.updateSuccess' : 'features.roles.message.createSuccess'
			),
			error: (error: unknown) => getRoleErrorMessage(error)
		});
		void promise.then(
			() => {
				isPending = false;
			},
			() => {
				isPending = false;
			}
		);
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content
		class="max-h-[90vh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-md"
		closeLabel={t('common.close')}
		onEscapeKeydown={(event: KeyboardEvent) => event.preventDefault()}
		onInteractOutside={(event: PointerEvent) => event.preventDefault()}
	>
		<Dialog.Header>
			<Dialog.Title>
				{t(isEdit ? 'features.roles.form.title.edit' : 'features.roles.form.title.create')}
			</Dialog.Title>
		</Dialog.Header>
		<form
			id={formId}
			class="-mx-4 no-scrollbar flex min-h-0 flex-col gap-4 overflow-y-auto px-4"
			novalidate
			onsubmit={handleSubmit}
		>
			<Field.FieldGroup class="gap-4">
				<Field.Field data-invalid={Boolean(errors.code)}>
					<Field.FieldLabel for={`${formId}-code`}>
						{t('features.roles.form.code')}
						<span class="text-destructive" aria-hidden="true">*</span>
					</Field.FieldLabel>
					<InputGroup.Root>
						<InputGroup.Input
							id={`${formId}-code`}
							maxlength={CODE_MAX_LENGTH}
							placeholder={t('features.roles.form.codePlaceholder')}
							disabled={isEdit}
							aria-invalid={Boolean(errors.code)}
							bind:value={code}
						/>
						<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
							{code.length}/{CODE_MAX_LENGTH}
						</InputGroup.Addon>
					</InputGroup.Root>
					{#if errors.code}
						<Field.Error>
							{!code.trim()
								? t('features.roles.form.codeRequired')
								: t('features.roles.form.codeFormat')}
						</Field.Error>
					{:else}
						<Field.Description>{t('features.roles.form.codeHint')}</Field.Description>
					{/if}
				</Field.Field>

				<Field.Field data-invalid={Boolean(errors.name)}>
					<Field.FieldLabel for={`${formId}-name`}>
						{t('features.roles.form.name')}
						<span class="text-destructive" aria-hidden="true">*</span>
					</Field.FieldLabel>
					<InputGroup.Root>
						<InputGroup.Input
							id={`${formId}-name`}
							maxlength={NAME_MAX_LENGTH}
							placeholder={t('features.roles.form.namePlaceholder')}
							disabled={isSuperAdmin}
							aria-invalid={Boolean(errors.name)}
							bind:value={name}
						/>
						<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
							{name.length}/{NAME_MAX_LENGTH}
						</InputGroup.Addon>
					</InputGroup.Root>
					{#if errors.name}
						<Field.Error>{t('features.roles.form.nameInvalid')}</Field.Error>
					{/if}
				</Field.Field>

				<Field.Field data-invalid={Boolean(errors.description)}>
					<Field.FieldLabel for={`${formId}-desc`}>
						{t('features.roles.form.description')}
					</Field.FieldLabel>
					<Textarea
						id={`${formId}-desc`}
						maxlength={DESC_MAX_LENGTH}
						rows={3}
						placeholder={t('features.roles.form.descriptionPlaceholder')}
						aria-invalid={Boolean(errors.description)}
						bind:value={description}
					/>
					<span class="self-end text-xs text-muted-foreground">
						{description.length}/{DESC_MAX_LENGTH}
					</span>
					{#if errors.description}
						<Field.Error>{t('features.roles.form.descriptionInvalid')}</Field.Error>
					{/if}
				</Field.Field>

				<SortField bind:value={sort} />

				<div
					class="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2"
				>
					<Field.FieldLabel for={`${formId}-enabled`}>
						{t('features.roles.form.enabled')}
					</Field.FieldLabel>
					<Switch
						id={`${formId}-enabled`}
						aria-label={t('features.roles.form.enabled')}
						disabled={isSuperAdmin}
						bind:checked={enabled}
					/>
				</div>
			</Field.FieldGroup>
		</form>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => (open = false)}>{t('common.cancel')}</Button>
			<Button type="submit" form={formId} disabled={isPending}>
				{#if isPending}
					<Spinner data-icon="inline-start" />
					{t('features.roles.form.saving')}
				{:else}
					{t('common.confirm')}
				{/if}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
