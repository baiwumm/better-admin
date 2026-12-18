<script lang="ts">
	import { z } from 'zod';
	import { toast } from 'svelte-sonner';
	import type { DeptTreeNode, Post, PostCategory } from '#lib/api-types.js';
	import { createPost, getPostErrorMessage, updatePost } from './post-api.js';
	import DeptTreeSelect from '#lib/components/common/dept-tree-select.svelte';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as InputGroup from '#lib/components/ui/input-group/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { t } from '#lib/i18n/index.js';

	/**
	 * 岗位新增/编辑弹窗（对齐 React 端 PostFormDialog）：
	 * - deptId 用 DeptTreeSelect（未选时必填校验阻断提交）；
	 * - 岗位类别三选一（管理岗 / 专业岗 / 生产岗）；
	 * - 同组织岗位名冲突由后端 409（POST_NAME_EXISTS）拦截，文案经 i18n 映射。
	 */
	type PostFormMode = 'create' | 'edit';

	const NAME_MAX_LENGTH = 100;
	const RANK_MAX_LENGTH = 20;
	const CATEGORY_OPTIONS: PostCategory[] = ['management', 'professional', 'production'];

	const postFormSchema = z.object({
		name: z.string().trim().min(1).max(NAME_MAX_LENGTH),
		deptId: z.string().min(1),
		category: z.enum(['management', 'professional', 'production']),
		rank: z.string().trim().max(RANK_MAX_LENGTH),
		status: z.enum(['enabled', 'disabled'])
	});

	let {
		open = $bindable(false),
		mode,
		post,
		tree,
		onSaved
	}: {
		open?: boolean;
		mode: PostFormMode;
		/** edit：被编辑的岗位；create：null */
		post: Post | null;
		/** 全量组织树（所属组织选择器数据源） */
		tree: DeptTreeNode[];
		onSaved: (post: Post, mode: PostFormMode) => void;
	} = $props();

	const formId = $props.id();
	const isEdit = $derived(mode === 'edit');

	let name = $state('');
	let deptId = $state('');
	let category = $state<PostCategory>('management');
	let rank = $state('');
	let statusEnabled = $state(true);
	let errors = $state<Record<string, string>>({});
	let isPending = $state(false);

	const categoryItems = $derived(
		CATEGORY_OPTIONS.map((value) => ({
			value,
			label: t(`features.posts.category.${value}`)
		}))
	);

	$effect(() => {
		if (!open) return;

		name = post?.name ?? '';
		deptId = post?.deptId ?? '';
		category = post?.category ?? 'management';
		rank = post?.rank ?? '';
		statusEnabled = (post?.status ?? 'enabled') === 'enabled';
		errors = {};
		isPending = false;
	});

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (isPending) return;

		const parsed = postFormSchema.safeParse({
			name,
			deptId,
			category,
			rank,
			status: statusEnabled ? 'enabled' : 'disabled'
		});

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
		const payload = {
			name: values.name,
			deptId: values.deptId,
			category: values.category,
			rank: values.rank,
			status: values.status
		};
		const promise = (async () => {
			const saved = isEdit ? await updatePost(post!.id, payload) : await createPost(payload);

			onSaved(saved, mode);
			open = false;

			return saved;
		})();

		toast.promise(promise, {
			loading: t('features.posts.form.saving'),
			success: t(isEdit ? 'features.posts.message.updated' : 'features.posts.message.created'),
			error: (error: unknown) => getPostErrorMessage(error)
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
				{t(isEdit ? 'features.posts.form.title.edit' : 'features.posts.form.title.create')}
			</Dialog.Title>
		</Dialog.Header>
		<form
			id={formId}
			class="-mx-4 no-scrollbar flex min-h-0 flex-col gap-4 overflow-y-auto px-4"
			novalidate
			onsubmit={handleSubmit}
		>
			<Field.FieldGroup class="gap-4">
				<DeptTreeSelect
					value={deptId}
					onChange={(next: string) => (deptId = next)}
					{tree}
					ariaLabel={t('features.posts.form.dept')}
					showLabel
					label={t('features.posts.form.dept')}
					invalid={Boolean(errors.deptId)}
					invalidMessage={t('features.posts.form.deptRequired')}
				/>

				<Field.Field data-invalid={Boolean(errors.name)}>
					<Field.FieldLabel for={`${formId}-name`}>
						{t('features.posts.form.name')}
						<span class="text-destructive" aria-hidden="true">*</span>
					</Field.FieldLabel>
					<InputGroup.Root>
						<InputGroup.Input
							id={`${formId}-name`}
							maxlength={NAME_MAX_LENGTH}
							placeholder={t('features.posts.form.namePlaceholder')}
							aria-invalid={Boolean(errors.name)}
							bind:value={name}
						/>
						<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
							{name.length}/{NAME_MAX_LENGTH}
						</InputGroup.Addon>
					</InputGroup.Root>
					{#if errors.name}
						<Field.Error>{t('features.posts.form.nameInvalid')}</Field.Error>
					{/if}
				</Field.Field>

				<Field.Field>
					<Field.FieldLabel for={`${formId}-category`}>
						{t('features.posts.form.category')}
					</Field.FieldLabel>
					<Select.Root
						type="single"
						value={category}
						items={categoryItems}
						onValueChange={(next: string) => (category = next as PostCategory)}
					>
						<Select.Trigger id={`${formId}-category`} class="w-full">
							<Select.Value placeholder={t('features.posts.form.categoryPlaceholder')} />
						</Select.Trigger>
						<Select.Content>
							<Select.Group>
								{#each categoryItems as option (option.value)}
									<Select.Item value={option.value} label={option.label}>
										{option.label}
									</Select.Item>
								{/each}
							</Select.Group>
						</Select.Content>
					</Select.Root>
				</Field.Field>

				<Field.Field data-invalid={Boolean(errors.rank)}>
					<Field.FieldLabel for={`${formId}-rank`}>
						{t('features.posts.form.rank')}
					</Field.FieldLabel>
					<Input
						id={`${formId}-rank`}
						maxlength={RANK_MAX_LENGTH}
						placeholder={t('features.posts.form.rankPlaceholder')}
						aria-invalid={Boolean(errors.rank)}
						bind:value={rank}
					/>
					{#if errors.rank}
						<Field.Error>{t('features.posts.form.rankInvalid')}</Field.Error>
					{/if}
				</Field.Field>

				<div
					class="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2"
				>
					<Field.FieldLabel for={`${formId}-status`}>
						{t('features.posts.form.status')}
					</Field.FieldLabel>
					<Switch
						id={`${formId}-status`}
						aria-label={t('features.posts.form.status')}
						bind:checked={statusEnabled}
					/>
				</div>
			</Field.FieldGroup>
		</form>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => (open = false)}>{t('common.cancel')}</Button>
			<Button type="submit" form={formId} disabled={isPending}>
				{#if isPending}
					<Spinner data-icon="inline-start" />
					{t('features.posts.form.saving')}
				{:else}
					{t('common.confirm')}
				{/if}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
