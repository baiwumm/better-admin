<script lang="ts">
	import { z } from 'zod';
	import { toast } from 'svelte-sonner';
	import type { MenuNode } from '#lib/api-types.js';
	import {
		addChildMenu,
		createMenu,
		getMenuErrorMessage,
		updateMenu,
		type MenuSaveInput
	} from './menu-api.js';
	import { collectSelfAndDescendantIds, flattenParentOptions } from './menu-tree-utils.js';
	import { usePermissions } from '#lib/hooks/use-permissions.svelte.js';
	import { I18N_KEY_PATTERN } from '#lib/constants.js';
	import { MENU_ICON_OPTIONS } from '#lib/icon-map.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as InputGroup from '#lib/components/ui/input-group/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import SortField from '#lib/components/common/sort-field.svelte';
	import { sortFieldSchema } from '#lib/validation.js';
	import { t } from '#lib/i18n/index.js';

	type MenuFormMode = 'create' | 'addChild' | 'edit';

	const EMPTY_ICON = 'circle';
	const LABEL_MAX_LENGTH = 20;
	const I18N_KEY_MAX_LENGTH = 100;
	const ICON_MAX_LENGTH = 30;
	const TO_MAX_LENGTH = 200;

	const menuFormSchema = z.object({
		parentId: z.string(),
		label: z.string().trim().min(1).max(LABEL_MAX_LENGTH),
		i18nKey: z
			.string()
			.trim()
			.max(I18N_KEY_MAX_LENGTH)
			.refine((value) => value === '' || I18N_KEY_PATTERN.test(value)),
		icon: z.string().trim().min(1).max(ICON_MAX_LENGTH),
		to: z
			.string()
			.trim()
			.max(TO_MAX_LENGTH)
			.refine((value) => value === '' || value.startsWith('/') || value.startsWith('https://')),
		sort: sortFieldSchema
	});

	let {
		open = $bindable(false),
		mode,
		node,
		tree,
		onSaved
	}: {
		open?: boolean;
		mode: MenuFormMode;
		node: MenuNode | null;
		tree: MenuNode[];
		onSaved: () => void;
	} = $props();

	const formId = $props.id();
	const permissionsQuery = usePermissions();
	const permissionItems = $derived(permissionsQuery.data ?? []);

	let isPending = $state(false);
	let parentId = $state('');
	let label = $state('');
	let i18nKey = $state('');
	let icon = $state('');
	let to = $state('');
	let sort = $state(0);
	let keepAlive = $state(false);
	let hideInMenu = $state(false);
	let enabled = $state(true);
	let defaultOpen = $state(false);
	let permBits = $state(0n);
	let errors = $state<Record<string, string>>({});

	const isEdit = $derived(mode === 'edit');

	$effect(() => {
		if (!open) return;

		const addChild = mode === 'addChild';

		parentId = addChild ? (node?.id ?? '') : (node?.parentId ?? '');
		label = addChild ? '' : (node?.label ?? '');
		i18nKey = addChild ? '' : (node?.i18nKey ?? '');
		icon = addChild ? '' : (node?.icon ?? '');
		to = addChild ? '' : (node?.to ?? '');
		sort = addChild ? 0 : (node?.sort ?? 0);
		keepAlive = addChild ? false : (node?.keepAlive ?? false);
		hideInMenu = addChild ? false : (node?.hideInMenu ?? false);
		enabled = addChild ? true : (node?.enabled ?? true);
		defaultOpen = addChild ? false : (node?.defaultOpen ?? false);
		errors = {};
		isPending = false;

		try {
			permBits = BigInt(node?.permissions ?? '0');
		} catch {
			permBits = 0n;
		}
	});

	const excludedIds = $derived(
		isEdit && node ? collectSelfAndDescendantIds(node) : new Set<string>()
	);
	const parentOptions = $derived(
		flattenParentOptions(tree).filter((option) => !excludedIds.has(option.id))
	);
	const parentSelectItems = $derived(
		parentOptions.map((option) => ({ value: option.id, label: option.label }))
	);

	const permissionLabels = $derived.by(() => {
		const map: Record<string, string> = {};

		for (const item of permissionItems) {
			const key = `features.permissions.items.${item.value}`;
			const name = t(key);

			map[item.value] = name === key ? item.label : name;
		}

		return map;
	});

	const permissionSelectItems = $derived(
		permissionItems.map((item) => ({
			value: item.value,
			label: permissionLabels[item.value] ?? item.value
		}))
	);

	const selectedPermissionValues = $derived(
		permissionItems
			.filter((item) => {
				const bits = BigInt(item.bits);

				return bits !== 0n && (permBits & bits) === bits;
			})
			.map((item) => item.value)
	);

	const titleKey = $derived(
		mode === 'edit'
			? 'features.menus.form.title.edit'
			: mode === 'addChild'
				? 'features.menus.form.title.addChild'
				: 'features.menus.form.title.create'
	);

	function handlePermissionChange(selected: string[]) {
		const chosen = new Set(selected);
		let next = 0n;

		for (const item of permissionItems) {
			if (chosen.has(item.value)) next |= BigInt(item.bits);
		}

		permBits = next;
	}

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (isPending) return;

		const parsed = menuFormSchema.safeParse({ parentId, label, i18nKey, icon, to, sort });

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

		const values = parsed.data;
		const normalizedSort = values.sort;
		const payload: MenuSaveInput = {
			label: values.label,
			i18nKey: values.i18nKey || null,
			icon: values.icon || EMPTY_ICON,
			to: values.to || null,
			parentId: values.parentId || null,
			sort: normalizedSort,
			keepAlive,
			hideInMenu,
			enabled,
			defaultOpen,
			permissions: permBits.toString()
		};
		const promise = (async () => {
			const saved =
				isEdit && node
					? await updateMenu(node.id, payload)
					: mode === 'addChild' && node
						? await addChildMenu(node.id, payload)
						: await createMenu(payload);

			onSaved();
			open = false;

			return saved;
		})();

		toast.promise(promise, {
			loading: t('features.menus.form.saving'),
			success: t(
				isEdit ? 'features.menus.message.updateSuccess' : 'features.menus.message.createSuccess'
			),
			error: (error: unknown) => getMenuErrorMessage(error)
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
		class="max-h-[90vh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-xl"
		closeLabel={t('common.close')}
		onEscapeKeydown={(event: KeyboardEvent) => event.preventDefault()}
		onInteractOutside={(event: PointerEvent) => event.preventDefault()}
	>
		<Dialog.Header>
			<Dialog.Title>{t(titleKey)}</Dialog.Title>
		</Dialog.Header>
		<form
			id={formId}
			class="-mx-4 no-scrollbar flex min-h-0 flex-col gap-4 overflow-y-auto px-4"
			novalidate
			onsubmit={handleSubmit}
		>
			<Field.FieldGroup class="gap-4">
				<Field.Field>
					<Field.FieldLabel>{t('features.menus.form.parent')}</Field.FieldLabel>
					<Select.Root
						type="single"
						value={parentId}
						items={parentSelectItems}
						disabled={mode === 'addChild'}
						allowDeselect
						onValueChange={(next: string) => (parentId = next ?? '')}
					>
						<Select.Trigger
							class="w-full"
							aria-label={t('features.menus.form.parent')}
							disabled={mode === 'addChild'}
						>
							<Select.Value placeholder={t('features.menus.form.parentPlaceholder')} />
						</Select.Trigger>
						<Select.Content>
							<Select.Group>
								{#each parentOptions as option (option.id)}
									<Select.Item value={option.id} label={option.label.trim()}>
										{option.label}
									</Select.Item>
								{/each}
							</Select.Group>
						</Select.Content>
					</Select.Root>
					<Field.Description>{t('features.menus.form.parentHint')}</Field.Description>
				</Field.Field>

				<Field.FieldGroup class="grid grid-cols-1 gap-4 sm:grid-cols-2">
					<Field.Field data-invalid={Boolean(errors.label)}>
						<Field.FieldLabel for={`${formId}-label`}>
							{t('features.menus.form.label')}
							<span class="text-destructive" aria-hidden="true">*</span>
						</Field.FieldLabel>
						<InputGroup.Root>
							<InputGroup.Input
								id={`${formId}-label`}
								maxlength={LABEL_MAX_LENGTH}
								placeholder={t('features.menus.form.labelPlaceholder')}
								aria-invalid={Boolean(errors.label)}
								bind:value={label}
							/>
							<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
								{label.length}/{LABEL_MAX_LENGTH}
							</InputGroup.Addon>
						</InputGroup.Root>
						{#if errors.label}
							<Field.Error>{t('features.menus.form.labelInvalid')}</Field.Error>
						{/if}
					</Field.Field>

					<Field.Field data-invalid={Boolean(errors.i18nKey)}>
						<Field.FieldLabel for={`${formId}-i18n`}>
							{t('features.menus.form.i18nKey')}
							<span class="text-destructive" aria-hidden="true">*</span>
						</Field.FieldLabel>
						<InputGroup.Root>
							<InputGroup.Input
								id={`${formId}-i18n`}
								maxlength={I18N_KEY_MAX_LENGTH}
								placeholder={t('features.menus.form.i18nKeyPlaceholder')}
								aria-invalid={Boolean(errors.i18nKey)}
								bind:value={i18nKey}
							/>
							<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
								{i18nKey.length}/{I18N_KEY_MAX_LENGTH}
							</InputGroup.Addon>
						</InputGroup.Root>
						{#if errors.i18nKey}
							<Field.Error>
								{!i18nKey.trim()
									? t('features.menus.form.i18nKeyRequired')
									: t('features.menus.form.i18nKeyFormat')}
							</Field.Error>
						{/if}
					</Field.Field>
				</Field.FieldGroup>

				<Field.FieldGroup class="grid grid-cols-1 gap-4 sm:grid-cols-2">
					<Field.Field data-invalid={Boolean(errors.icon)}>
						<Field.FieldLabel for={`${formId}-icon`}>
							{t('features.menus.form.icon')}
							<span class="text-destructive" aria-hidden="true">*</span>
						</Field.FieldLabel>
						<InputGroup.Root>
							<InputGroup.Input
								id={`${formId}-icon`}
								maxlength={ICON_MAX_LENGTH}
								list={`${formId}-icon-options`}
								placeholder={t('features.menus.form.iconPlaceholder')}
								aria-label={t('features.menus.form.icon')}
								aria-invalid={Boolean(errors.icon)}
								bind:value={icon}
							/>
							<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
								{icon.length}/{ICON_MAX_LENGTH}
							</InputGroup.Addon>
						</InputGroup.Root>
						<datalist id={`${formId}-icon-options`}>
							{#each MENU_ICON_OPTIONS as option (option)}
								<option value={option}></option>
							{/each}
						</datalist>
						{#if errors.icon}
							<Field.Error>{t('features.menus.form.iconRequired')}</Field.Error>
						{/if}
					</Field.Field>

					<Field.Field data-invalid={Boolean(errors.to)}>
						<Field.FieldLabel for={`${formId}-to`}>
							{t('features.menus.form.route')}
						</Field.FieldLabel>
						<InputGroup.Root>
							<InputGroup.Input
								id={`${formId}-to`}
								maxlength={TO_MAX_LENGTH}
								placeholder={t('features.menus.form.routePlaceholder')}
								aria-invalid={Boolean(errors.to)}
								bind:value={to}
							/>
							<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
								{to.length}/{TO_MAX_LENGTH}
							</InputGroup.Addon>
						</InputGroup.Root>
						{#if errors.to}
							<Field.Error>{t('features.menus.form.routeFormat')}</Field.Error>
						{:else}
							<Field.Description>{t('features.menus.form.routeHint')}</Field.Description>
						{/if}
					</Field.Field>
				</Field.FieldGroup>

				<Field.Field>
					<Field.FieldLabel>{t('features.menus.form.permissions')}</Field.FieldLabel>
					<Select.Root
						type="multiple"
						value={selectedPermissionValues}
						items={permissionSelectItems}
						onValueChange={(next: string[]) => handlePermissionChange(next)}
					>
						<Select.Trigger class="w-full" aria-label={t('features.menus.form.permissions')}>
							<Select.Value placeholder={t('features.menus.form.permissionsPlaceholder')} />
						</Select.Trigger>
						<Select.Content>
							<Select.Group>
								{#each permissionSelectItems as option (option.value)}
									<Select.Item value={option.value} label={option.label}>
										{option.label}
									</Select.Item>
								{/each}
							</Select.Group>
						</Select.Content>
					</Select.Root>
				</Field.Field>

				<SortField bind:value={sort} error={errors.sort} />

				<Field.FieldGroup class="grid grid-cols-1 gap-3 sm:grid-cols-2">
					<div
						class="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2"
					>
						<Field.FieldLabel for={`${formId}-keepalive`}>
							{t('features.menus.form.keepAlive')}
						</Field.FieldLabel>
						<Switch
							id={`${formId}-keepalive`}
							aria-label={t('features.menus.form.keepAlive')}
							bind:checked={keepAlive}
						/>
					</div>
					<div
						class="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2"
					>
						<Field.FieldLabel for={`${formId}-hide`}>
							{t('features.menus.form.hideInMenu')}
						</Field.FieldLabel>
						<Switch
							id={`${formId}-hide`}
							aria-label={t('features.menus.form.hideInMenu')}
							bind:checked={hideInMenu}
						/>
					</div>
					<div
						class="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2"
					>
						<Field.FieldLabel for={`${formId}-enabled`}>
							{t('features.menus.form.enabled')}
						</Field.FieldLabel>
						<Switch
							id={`${formId}-enabled`}
							aria-label={t('features.menus.form.enabled')}
							bind:checked={enabled}
						/>
					</div>
					<div
						class="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2"
					>
						<Field.FieldLabel for={`${formId}-default-open`}>
							{t('features.menus.form.defaultOpen')}
						</Field.FieldLabel>
						<Switch
							id={`${formId}-default-open`}
							aria-label={t('features.menus.form.defaultOpen')}
							bind:checked={defaultOpen}
						/>
					</div>
				</Field.FieldGroup>
			</Field.FieldGroup>
		</form>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => (open = false)}>{t('common.cancel')}</Button>
			<Button type="submit" form={formId} disabled={isPending}>
				{#if isPending}
					<Spinner data-icon="inline-start" />
					{t('features.menus.form.saving')}
				{:else}
					{t('common.confirm')}
				{/if}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
