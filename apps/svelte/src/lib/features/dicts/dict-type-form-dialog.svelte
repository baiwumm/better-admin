<script lang="ts">
	import { z } from 'zod';
	import { toast } from 'svelte-sonner';
	import type { DictType } from '#lib/api-types.js';
	import { createDictType, getDictErrorMessage, updateDictType } from './dict-api.js';
	import { DICT_TYPE_CODE_PATTERN } from '#lib/constants.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as InputGroup from '#lib/components/ui/input-group/index.js';
	import { Textarea } from '#lib/components/ui/textarea/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { t } from '#lib/i18n/index.js';

	type DictTypeFormMode = 'create' | 'edit';

	const CODE_MAX_LENGTH = 50;
	const NAME_MAX_LENGTH = 20;
	const DESCRIPTION_MAX_LENGTH = 200;

	const typeFormSchema = z.object({
		code: z.string().trim().min(1).max(CODE_MAX_LENGTH).regex(DICT_TYPE_CODE_PATTERN),
		name: z.string().trim().min(1).max(NAME_MAX_LENGTH),
		description: z.string().trim().max(DESCRIPTION_MAX_LENGTH)
	});

	let {
		open = $bindable(false),
		mode,
		type,
		onSaved
	}: {
		open?: boolean;
		mode: DictTypeFormMode;
		type: DictType | null;
		onSaved: (saved: DictType, mode: DictTypeFormMode) => void;
	} = $props();

	const formId = $props.id();
	let isPending = $state(false);
	let code = $state('');
	let name = $state('');
	let description = $state('');
	let errors = $state<Record<string, string>>({});

	const isEdit = $derived(mode === 'edit');

	$effect(() => {
		if (open) {
			code = type?.code ?? '';
			name = type?.name ?? '';
			description = type?.description ?? '';
			errors = {};
			isPending = false;
		}
	});

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (isPending) return;

		const parsed = typeFormSchema.safeParse({ code, name, description });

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
		const promise = (async () => {
			const saved = isEdit
				? await updateDictType(type!.code, { name: values.name, description: values.description })
				: await createDictType({
						code: values.code,
						name: values.name,
						description: values.description || undefined
					});

			onSaved(saved, mode);
			open = false;

			return saved;
		})();

		toast.promise(promise, {
			loading: t('features.dicts.form.saving'),
			success: t(
				isEdit ? 'features.dicts.message.typeUpdated' : 'features.dicts.message.typeCreated'
			),
			error: (error: unknown) => getDictErrorMessage(error)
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
				{t(isEdit ? 'features.dicts.form.title.editType' : 'features.dicts.form.title.createType')}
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
						{t('features.dicts.form.code')}
						<span class="text-destructive" aria-hidden="true">*</span>
					</Field.FieldLabel>
					<InputGroup.Root>
						<InputGroup.Input
							id={`${formId}-code`}
							maxlength={CODE_MAX_LENGTH}
							placeholder="user_status"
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
								? t('features.dicts.form.codeRequired')
								: t('features.dicts.form.codeFormat')}
						</Field.Error>
					{:else}
						<Field.Description>{t('features.dicts.form.codeHint')}</Field.Description>
					{/if}
				</Field.Field>

				<Field.Field data-invalid={Boolean(errors.name)}>
					<Field.FieldLabel for={`${formId}-name`}>
						{t('features.dicts.form.name')}
						<span class="text-destructive" aria-hidden="true">*</span>
					</Field.FieldLabel>
					<InputGroup.Root>
						<InputGroup.Input
							id={`${formId}-name`}
							maxlength={NAME_MAX_LENGTH}
							placeholder={t('features.dicts.form.namePlaceholder')}
							aria-invalid={Boolean(errors.name)}
							bind:value={name}
						/>
						<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
							{name.length}/{NAME_MAX_LENGTH}
						</InputGroup.Addon>
					</InputGroup.Root>
					{#if errors.name}
						<Field.Error>{t('features.dicts.form.nameInvalid')}</Field.Error>
					{/if}
				</Field.Field>

				<Field.Field data-invalid={Boolean(errors.description)}>
					<Field.FieldLabel for={`${formId}-desc`}>
						{t('features.dicts.form.description')}
					</Field.FieldLabel>
					<Textarea
						id={`${formId}-desc`}
						maxlength={DESCRIPTION_MAX_LENGTH}
						rows={3}
						placeholder={t('features.dicts.form.descriptionPlaceholder')}
						aria-invalid={Boolean(errors.description)}
						bind:value={description}
					/>
					<span class="self-end text-xs text-muted-foreground">
						{description.length}/{DESCRIPTION_MAX_LENGTH}
					</span>
					{#if errors.description}
						<Field.Error>{t('features.dicts.form.descriptionInvalid')}</Field.Error>
					{/if}
				</Field.Field>
			</Field.FieldGroup>
		</form>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => (open = false)}>{t('common.cancel')}</Button>
			<Button type="submit" form={formId} disabled={isPending}>
				{#if isPending}
					<Spinner data-icon="inline-start" />
					{t('features.dicts.form.saving')}
				{:else}
					{t('common.confirm')}
				{/if}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
