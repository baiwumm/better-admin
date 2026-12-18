<script lang="ts">
	import { z } from 'zod';
	import { toast } from 'svelte-sonner';
	import type { DictItem } from '#lib/api-types.js';
	import type { DictItemSaveInput } from './dict-api.js';
	import { createDictItem, getDictErrorMessage, updateDictItem } from './dict-api.js';
	import { I18N_KEY_PATTERN } from '#lib/constants.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as InputGroup from '#lib/components/ui/input-group/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import SortField from '#lib/components/common/sort-field.svelte';
	import { sortFieldSchema } from '#lib/validation.js';
	import { t } from '#lib/i18n/index.js';

	type DictItemFormMode = 'create' | 'edit';

	const VALUE_MAX_LENGTH = 50;
	const LABEL_MAX_LENGTH = 20;
	const I18N_KEY_MAX_LENGTH = 100;

	const itemFormSchema = z.object({
		value: z.string().trim().min(1).max(VALUE_MAX_LENGTH),
		label: z.string().trim().min(1).max(LABEL_MAX_LENGTH),
		i18nKey: z
			.string()
			.trim()
			.max(I18N_KEY_MAX_LENGTH)
			.refine((value) => value === '' || I18N_KEY_PATTERN.test(value)),
		sort: sortFieldSchema
	});

	let {
		open = $bindable(false),
		mode,
		typeCode,
		item,
		onSaved
	}: {
		open?: boolean;
		mode: DictItemFormMode;
		typeCode: string;
		item: DictItem | null;
		onSaved: () => void;
	} = $props();

	const formId = $props.id();
	let isPending = $state(false);
	let value = $state('');
	let label = $state('');
	let i18nKey = $state('');
	let sort = $state(0);
	let enabled = $state(true);
	let errors = $state<Record<string, string>>({});

	const isEdit = $derived(mode === 'edit');

	$effect(() => {
		if (open) {
			value = item?.value ?? '';
			label = item?.label ?? '';
			i18nKey = item?.i18nKey ?? '';
			sort = item?.sort ?? 0;
			enabled = item?.enabled ?? true;
			errors = {};
			isPending = false;
		}
	});

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (isPending) return;

		const parsed = itemFormSchema.safeParse({ value, label, i18nKey, sort });

		if (!parsed.success) {
			const next: Record<string, string> = {};

			for (const issue of parsed.error.issues) {
				const field = String(issue.path[0] ?? '');

				if (field && !next[field]) {
					next[field] = field === 'sort' ? `${t('common.column.sort')} 0–999` : issue.message;
				}
			}

			errors = next;

			return;
		}

		errors = {};
		isPending = true;

		const input: DictItemSaveInput = {
			value: parsed.data.value,
			label: parsed.data.label,
			i18nKey: parsed.data.i18nKey,
			sort: parsed.data.sort,
			enabled
		};
		const promise = (async () => {
			const saved = isEdit
				? await updateDictItem(item!.id, input)
				: await createDictItem(typeCode, input);

			onSaved();
			open = false;

			return saved;
		})();

		toast.promise(promise, {
			loading: t('features.dicts.form.saving'),
			success: t(
				isEdit ? 'features.dicts.message.itemUpdated' : 'features.dicts.message.itemCreated'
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
				{t(isEdit ? 'features.dicts.form.title.editItem' : 'features.dicts.form.title.createItem')}
			</Dialog.Title>
		</Dialog.Header>
		<form
			id={formId}
			class="-mx-4 no-scrollbar flex min-h-0 flex-col gap-4 overflow-y-auto px-4"
			novalidate
			onsubmit={handleSubmit}
		>
			<Field.FieldGroup class="gap-4">
				<Field.Field data-invalid={Boolean(errors.value)}>
					<Field.FieldLabel for={`${formId}-value`}>
						{t('features.dicts.form.value')}
						<span class="text-destructive" aria-hidden="true">*</span>
					</Field.FieldLabel>
					<InputGroup.Root>
						<InputGroup.Input
							id={`${formId}-value`}
							maxlength={VALUE_MAX_LENGTH}
							placeholder="1"
							aria-invalid={Boolean(errors.value)}
							bind:value
						/>
						<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
							{value.length}/{VALUE_MAX_LENGTH}
						</InputGroup.Addon>
					</InputGroup.Root>
					{#if errors.value}
						<Field.Error>{t('features.dicts.form.valueInvalid')}</Field.Error>
					{/if}
				</Field.Field>

				<Field.Field data-invalid={Boolean(errors.label)}>
					<Field.FieldLabel for={`${formId}-label`}>
						{t('features.dicts.form.label')}
						<span class="text-destructive" aria-hidden="true">*</span>
					</Field.FieldLabel>
					<InputGroup.Root>
						<InputGroup.Input
							id={`${formId}-label`}
							maxlength={LABEL_MAX_LENGTH}
							placeholder={t('features.dicts.form.labelPlaceholder')}
							aria-invalid={Boolean(errors.label)}
							bind:value={label}
						/>
						<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
							{label.length}/{LABEL_MAX_LENGTH}
						</InputGroup.Addon>
					</InputGroup.Root>
					{#if errors.label}
						<Field.Error>{t('features.dicts.form.labelInvalid')}</Field.Error>
					{/if}
				</Field.Field>

				<Field.Field data-invalid={Boolean(errors.i18nKey)}>
					<Field.FieldLabel for={`${formId}-i18n`}>
						{t('features.dicts.form.i18nKey')}
					</Field.FieldLabel>
					<InputGroup.Root>
						<InputGroup.Input
							id={`${formId}-i18n`}
							maxlength={I18N_KEY_MAX_LENGTH}
							placeholder={`dict.${typeCode}.xxx`}
							aria-invalid={Boolean(errors.i18nKey)}
							bind:value={i18nKey}
						/>
						<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
							{i18nKey.length}/{I18N_KEY_MAX_LENGTH}
						</InputGroup.Addon>
					</InputGroup.Root>
					{#if errors.i18nKey}
						<Field.Error>{t('features.dicts.form.i18nKeyFormat')}</Field.Error>
					{:else}
						<Field.Description>{t('features.dicts.form.i18nKeyHint')}</Field.Description>
					{/if}
				</Field.Field>

				<SortField bind:value={sort} error={errors.sort} />

				<div
					class="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2"
				>
					<Field.FieldLabel for={`${formId}-enabled`}>
						{t('features.dicts.form.enabled')}
					</Field.FieldLabel>
					<Switch
						id={`${formId}-enabled`}
						aria-label={t('features.dicts.form.enabled')}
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
					{t('features.dicts.form.saving')}
				{:else}
					{t('common.confirm')}
				{/if}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
