<script lang="ts">
	import { z } from 'zod';
	import { sortFieldSchema } from '#lib/validation.js';
	import { toast } from 'svelte-sonner';
	import type { Dept, DeptTreeNode, User } from '#lib/api-types.js';
	import { createDept, getDeptErrorMessage, updateDept } from './dept-api.js';
	import { fetchUsers } from '#lib/features/users/user-api.js';
	import DeptTreeSelect from '#lib/components/common/dept-tree-select.svelte';
	import SortField from '#lib/components/common/sort-field.svelte';
	import UserInfo from '#lib/components/user-info.svelte';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as InputGroup from '#lib/components/ui/input-group/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { t } from '#lib/i18n/index.js';

	/**
	 * 组织新增/编辑弹窗（对齐 React 端 DeptFormDialog）：
	 * - 上级组织用 DeptTreeSelect（可清空回退顶级；编辑时禁选自身与后代，停用组织禁选）；
	 *   「新增子组织」入口进入时上级锁定为所选父级；
	 * - 负责人拉取 /users（分页 50，可点「加载更多」续拉），无权限时降级禁用不阻塞表单；
	 * - 名称/编码冲突由后端 409 拦截，文案经 getDeptErrorMessage 映射。
	 */
	type DeptFormMode = 'create' | 'edit';

	const NAME_MAX_LENGTH = 100;
	const CODE_MAX_LENGTH = 50;
	const LEADER_PAGE_SIZE = 50;

	const deptFormSchema = z.object({
		name: z.string().trim().min(1).max(NAME_MAX_LENGTH),
		code: z.string().trim().max(CODE_MAX_LENGTH),
		parentId: z.string(),
		leaderId: z.string(),
		sort: sortFieldSchema,
		status: z.enum(['enabled', 'disabled'])
	});

	let {
		open = $bindable(false),
		mode,
		dept,
		parentNode,
		tree,
		onSaved
	}: {
		open?: boolean;
		mode: DeptFormMode;
		/** edit：被编辑的组织；create：null */
		dept: Dept | null;
		/** create：预设的父级组织（在选中节点下新增）；edit：忽略 */
		parentNode: DeptTreeNode | null;
		/** 全量组织树（父级选择器数据源） */
		tree: DeptTreeNode[];
		onSaved: (dept: Dept, mode: DeptFormMode) => void;
	} = $props();

	const formId = $props.id();
	const isEdit = $derived(mode === 'edit');
	const isCreateChild = $derived(mode === 'create' && Boolean(parentNode));

	let name = $state('');
	let code = $state('');
	let parentId = $state('');
	let leaderId = $state('');
	let sort = $state(0);
	let statusEnabled = $state(true);
	let errors = $state<Record<string, string>>({});
	let isPending = $state(false);

	let leaderUsers = $state<User[]>([]);
	let leaderTotal = $state(0);
	let leaderLoading = $state(false);
	let leaderLoadingMore = $state(false);
	let leaderFailed = $state(false);

	const currentLeader = $derived(
		isEdit && dept?.leaderId
			? { id: dept.leaderId, displayName: dept.leaderName ?? dept.leaderId }
			: null
	);
	const currentLeaderVisible = $derived(
		!currentLeader || leaderUsers.some((user) => user.id === currentLeader.id)
	);
	const hasMoreLeaders = $derived(leaderUsers.length < leaderTotal);
	const leaderPlaceholder = $derived(
		leaderFailed
			? t('features.depts.form.leaderLoadFailed')
			: leaderUsers.length === 0 && !currentLeader && !leaderLoading
				? t('features.depts.form.leaderEmpty')
				: t('features.depts.form.leaderPlaceholder')
	);
	const leaderItems = $derived([
		...(currentLeader && !currentLeaderVisible
			? [{ value: currentLeader.id, label: currentLeader.displayName }]
			: []),
		...leaderUsers.map((user) => ({
			value: user.id,
			label: user.displayName || user.username
		}))
	]);

	async function loadLeaders(page: number) {
		if (page === 1) {
			leaderLoading = true;
		} else {
			leaderLoadingMore = true;
		}

		try {
			const result = await fetchUsers({ page, pageSize: LEADER_PAGE_SIZE });

			leaderUsers = page === 1 ? result.data : [...leaderUsers, ...result.data];
			leaderTotal = result.pagination.total;
			leaderFailed = false;
		} catch {
			if (page === 1) leaderFailed = true;
		} finally {
			leaderLoading = false;
			leaderLoadingMore = false;
		}
	}

	$effect(() => {
		if (!open) return;

		name = dept?.name ?? '';
		code = dept?.code ?? '';
		parentId = dept ? (dept.parentId ?? '') : (parentNode?.id ?? '');
		leaderId = dept?.leaderId ?? '';
		sort = dept?.sort ?? 0;
		statusEnabled = (dept?.status ?? 'enabled') === 'enabled';
		errors = {};
		isPending = false;
		leaderUsers = [];
		leaderTotal = 0;
		leaderFailed = false;
		void loadLeaders(1);
	});

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (isPending) return;

		const parsed = deptFormSchema.safeParse({
			name,
			code,
			parentId,
			leaderId,
			sort,
			status: statusEnabled ? 'enabled' : 'disabled'
		});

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
		const payload = {
			name: values.name,
			code: values.code || null,
			parentId: values.parentId || null,
			leaderId: values.leaderId || null,
			sort: values.sort,
			status: values.status
		};
		const promise = (async () => {
			const saved = isEdit ? await updateDept(dept!.id, payload) : await createDept(payload);

			onSaved(saved, mode);
			open = false;

			return saved;
		})();

		toast.promise(promise, {
			loading: t('features.depts.form.saving'),
			success: t(isEdit ? 'features.depts.message.updated' : 'features.depts.message.created'),
			error: (error: unknown) => getDeptErrorMessage(error)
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
				{t(isEdit ? 'features.depts.form.title.edit' : 'features.depts.form.title.create')}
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
					value={parentId}
					onChange={(next: string) => (parentId = next)}
					{tree}
					selfId={isEdit ? (dept?.id ?? null) : null}
					ariaLabel={t('features.depts.form.parent')}
					showLabel
					label={t('features.depts.form.parent')}
					hint={t('features.depts.form.parentHint')}
					disabled={isCreateChild}
					clearable={!isCreateChild}
				/>

				<Field.Field data-invalid={Boolean(errors.name)}>
					<Field.FieldLabel for={`${formId}-name`}>
						{t('features.depts.form.name')}
						<span class="text-destructive" aria-hidden="true">*</span>
					</Field.FieldLabel>
					<InputGroup.Root>
						<InputGroup.Input
							id={`${formId}-name`}
							maxlength={NAME_MAX_LENGTH}
							placeholder={t('features.depts.form.namePlaceholder')}
							aria-invalid={Boolean(errors.name)}
							bind:value={name}
						/>
						<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
							{name.length}/{NAME_MAX_LENGTH}
						</InputGroup.Addon>
					</InputGroup.Root>
					{#if errors.name}
						<Field.Error>{t('features.depts.form.nameInvalid')}</Field.Error>
					{/if}
				</Field.Field>

				<Field.Field data-invalid={Boolean(errors.code)}>
					<Field.FieldLabel for={`${formId}-code`}>
						{t('features.depts.form.code')}
					</Field.FieldLabel>
					<InputGroup.Root>
						<InputGroup.Input
							id={`${formId}-code`}
							maxlength={CODE_MAX_LENGTH}
							placeholder="DEPT-001"
							aria-invalid={Boolean(errors.code)}
							bind:value={code}
						/>
						<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
							{code.length}/{CODE_MAX_LENGTH}
						</InputGroup.Addon>
					</InputGroup.Root>
					{#if errors.code}
						<Field.Error>{t('features.depts.form.codeInvalid')}</Field.Error>
					{:else}
						<Field.Description>{t('features.depts.form.codeHint')}</Field.Description>
					{/if}
				</Field.Field>

				<Field.Field>
					<Field.FieldLabel for={`${formId}-leader`}>
						{t('features.depts.form.leader')}
					</Field.FieldLabel>
					<Select.Root
						type="single"
						value={leaderId || ''}
						items={leaderItems}
						disabled={leaderFailed}
						onValueChange={(next: string) => (leaderId = next)}
					>
						<Select.Trigger id={`${formId}-leader`} class="w-full">
							<Select.Value placeholder={leaderPlaceholder} />
							{#if leaderLoading}
								<Spinner class="size-4" />
							{/if}
						</Select.Trigger>
						<Select.Content>
							<Select.Group>
								{#if currentLeader && !currentLeaderVisible}
									<Select.Item value={currentLeader.id} label={currentLeader.displayName}>
										<span class="text-sm">{currentLeader.displayName}</span>
									</Select.Item>
								{/if}
								{#each leaderUsers as user (user.id)}
									<Select.Item value={user.id} label={user.displayName || user.username}>
										<UserInfo subtitle="username" {user} />
									</Select.Item>
								{/each}
							</Select.Group>
							{#if hasMoreLeaders && !leaderFailed}
								<div class="p-1">
									<Button
										type="button"
										variant="ghost"
										size="sm"
										class="w-full"
										disabled={leaderLoadingMore}
										onclick={() =>
											void loadLeaders(Math.floor(leaderUsers.length / LEADER_PAGE_SIZE) + 1)}
									>
										{#if leaderLoadingMore}
											<Spinner data-icon="inline-start" />
										{/if}
										{t('features.depts.form.leaderLoadingMore')}
									</Button>
								</div>
							{/if}
						</Select.Content>
					</Select.Root>
				</Field.Field>

				<SortField bind:value={sort} error={errors.sort} />

				<div
					class="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2"
				>
					<Field.FieldLabel for={`${formId}-status`}>
						{t('features.depts.form.status')}
					</Field.FieldLabel>
					<Switch
						id={`${formId}-status`}
						aria-label={t('features.depts.form.status')}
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
					{t('features.depts.form.saving')}
				{:else}
					{t('common.confirm')}
				{/if}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
