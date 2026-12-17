<script lang="ts">
	import {
		DateFormatter,
		getLocalTimeZone,
		parseDate,
		type DateValue
	} from '@internationalized/date';
	import CalendarIcon from '@lucide/svelte/icons/calendar';
	import { createQuery } from '@tanstack/svelte-query';
	import { fromStore, toStore } from 'svelte/store';
	import { toast } from 'svelte-sonner';
	import { z } from 'zod';
	import type { Post, Role, User, UserStatus } from '#lib/api-types.js';
	import {
		ROLE_OPTIONS_QUERY_KEY,
		createUser,
		fetchRoleOptions,
		getUserErrorMessage,
		updateUser
	} from './user-api.js';
	import { DEPTS_TREE_QUERY_KEY, fetchDeptTree } from '#lib/features/org/dept-api.js';
	import { fetchPosts } from '#lib/features/org/post-api.js';
	import DeptTreeSelect from '#lib/components/common/dept-tree-select.svelte';
	import PasswordField from '#lib/components/common/password-field.svelte';
	import { Calendar } from '#lib/components/ui/calendar/index.js';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as InputGroup from '#lib/components/ui/input-group/index.js';
	import * as Popover from '#lib/components/ui/popover/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { getPasswordError } from '#lib/password-validation.js';
	import { SUPER_ADMIN_ROLE_CODE } from '#lib/constants.js';
	import { isProtectedUser, isSuperAdminOperator } from '#lib/user-protection.js';
	import { authStore } from '#lib/stores/auth-store.svelte.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';
	import { cn } from '#lib/utils.js';
	import { t } from '#lib/i18n/index.js';

	type UserFormMode = 'create' | 'edit';

	const USERNAME_MAX_LENGTH = 50;
	const DISPLAY_NAME_MAX_LENGTH = 50;
	const EMAIL_MAX_LENGTH = 100;
	const EMPLOYEE_NO_MAX_LENGTH = 50;
	const emailSchema = z.email().max(EMAIL_MAX_LENGTH);
	const ENTRY_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

	/**
	 * 用户新增/编辑弹窗（对齐 React 端 UserFormDialog）：
	 * username 仅创建可填；roleIds / postIds 全量替换；组织中心关联字段全量下发。
	 */
	let {
		open = $bindable(false),
		mode,
		user,
		onSaved
	}: {
		open?: boolean;
		mode: UserFormMode;
		user: User | null;
		onSaved: () => void;
	} = $props();

	const formId = $props.id();
	const isEdit = $derived(mode === 'edit');
	const currentUser = $derived(authStore.user);
	const currentUserIsSuperAdmin = $derived(isSuperAdminOperator(currentUser));
	const isStatusLocked = $derived(isEdit && user !== null && isProtectedUser(user, currentUser));

	// 选项数据源只在弹窗打开时启用（对齐 React 每次打开重挂载内层 Modal 的语义：
	// 打开时按需拉取、失败可重试，而非进页面即预取且打开时不再刷新）
	const roleQueryOptions = toStore(() => ({
		queryKey: ROLE_OPTIONS_QUERY_KEY,
		queryFn: fetchRoleOptions,
		staleTime: 60_000,
		enabled: open
	}));
	const roleQuery = createQuery(roleQueryOptions);
	const roleState = fromStore(roleQuery);
	const deptTreeQueryOptions = toStore(() => ({
		queryKey: DEPTS_TREE_QUERY_KEY,
		queryFn: fetchDeptTree,
		staleTime: 60_000,
		enabled: open
	}));
	const deptTreeQuery = createQuery(deptTreeQueryOptions);
	const deptTreeState = fromStore(deptTreeQuery);
	const postsQueryOptions = toStore(() => ({
		queryKey: ['org', 'posts', 'options'],
		queryFn: () => fetchPosts({ page: 1, pageSize: 50 }),
		staleTime: 60_000,
		enabled: open
	}));
	const postsQuery = createQuery(postsQueryOptions);
	const postsState = fromStore(postsQuery);

	const roleOptions = $derived.by<Role[]>(() => {
		const fetched = roleState.current.data ?? [];

		return currentUserIsSuperAdmin
			? fetched
			: fetched.filter((role: Role) => role.code !== SUPER_ADMIN_ROLE_CODE);
	});
	const postOptions = $derived<Post[]>(postsState.current.data?.data ?? []);

	let isPending = $state(false);
	let username = $state('');
	let displayName = $state('');
	let email = $state('');
	let password = $state('');
	let confirmPassword = $state('');
	let status = $state<UserStatus>('active');
	let roleIds = $state<string[]>([]);
	let deptId = $state('');
	let employeeNo = $state('');
	let entryDate = $state('');
	let entryDatePickerOpen = $state(false);
	let employmentStatus = $state<'employed' | 'resigned'>('employed');
	let gender = $state('');
	let postIds = $state<string[]>([]);
	let mainPostId = $state('');
	let errors = $state<Record<string, string>>({});

	$effect(() => {
		if (!open) return;

		username = user?.username ?? '';
		displayName = user?.displayName ?? '';
		email = user?.email ?? '';
		password = '';
		confirmPassword = '';
		status = user?.status ?? 'active';
		roleIds = user?.roles.map((role) => role.id) ?? [];
		deptId = user?.deptId ?? '';
		employeeNo = user?.employeeNo ?? '';
		entryDate = user?.entryDate ?? '';
		entryDatePickerOpen = false;
		employmentStatus = user?.employmentStatus ?? 'employed';
		gender = user?.gender ?? '';
		postIds = user?.posts.map((post) => post.id) ?? [];
		mainPostId = user?.posts.find((post) => post.isMain)?.id ?? '';
		errors = {};
		isPending = false;
	});

	// 取消勾选已设为主岗的岗位时联动清空 mainPostId
	$effect(() => {
		if (mainPostId && !postIds.includes(mainPostId)) {
			mainPostId = '';
		}
	});

	// 表单字段 entryDate 始终是 YYYY-MM-DD 字符串（或空串），Date Picker 用 DateValue：
	// 两侧经 parseDate / toString 桥接，空串即未设置
	const entryDateValue = $derived.by<DateValue | undefined>(() => {
		if (!entryDate) return undefined;

		try {
			return parseDate(entryDate);
		} catch {
			return undefined;
		}
	});
	const entryDateText = $derived.by(() => {
		if (!entryDateValue) return t('features.users.form.entryDatePlaceholder');

		const formatter = new DateFormatter(languageStore.language, { dateStyle: 'medium' });

		return formatter.format(entryDateValue.toDate(getLocalTimeZone()));
	});

	const roleSelectItems = $derived(
		roleOptions.map((role) => ({ value: role.id, label: role.name }))
	);
	const postSelectItems = $derived(
		postOptions.map((post) => ({
			value: post.id,
			label: post.name,
			disabled: post.status !== 'enabled'
		}))
	);
	const mainPostOptions = $derived(postOptions.filter((post) => postIds.includes(post.id)));
	const mainPostSelectItems = $derived(
		mainPostOptions.map((post) => ({ value: post.id, label: post.name }))
	);

	const employmentItems = $derived([
		{ value: 'employed', label: t('features.users.employment.employed') },
		{ value: 'resigned', label: t('features.users.employment.resigned') }
	]);
	const genderItems = $derived([
		{ value: 'male', label: t('features.users.gender.male') },
		{ value: 'female', label: t('features.users.gender.female') }
	]);

	function validate(): Record<string, string> {
		const next: Record<string, string> = {};

		if (!username.trim() || username.trim().length > USERNAME_MAX_LENGTH) next.username = 'invalid';
		if (!displayName.trim() || displayName.trim().length > DISPLAY_NAME_MAX_LENGTH)
			next.displayName = 'invalid';
		if (!emailSchema.safeParse(email).success) next.email = 'invalid';
		if (roleIds.length > 5) next.roleIds = 'rolesMax';
		if (postIds.length > 20) next.postIds = 'postsMax';
		if (employeeNo.trim().length > EMPLOYEE_NO_MAX_LENGTH) next.employeeNo = 'invalid';
		if (entryDate !== '' && !ENTRY_DATE_PATTERN.test(entryDate)) next.entryDate = 'invalid';

		if (!isEdit) {
			const passwordError = getPasswordError(password, username.trim());

			if (passwordError) next.password = passwordError;
			if (password !== confirmPassword) next.confirmPassword = 'confirmPasswordMismatch';
		}

		return next;
	}

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (isPending) return;

		const nextErrors = validate();

		if (Object.keys(nextErrors).length > 0) {
			errors = nextErrors;

			return;
		}

		errors = {};
		isPending = true;

		const shared = {
			email,
			displayName: displayName.trim(),
			status,
			roleIds,
			deptId: deptId || null,
			employeeNo: employeeNo.trim() || null,
			entryDate: entryDate || null,
			employmentStatus,
			gender: gender === '' ? null : (gender as 'male' | 'female'),
			postIds,
			mainPostId: mainPostId || null
		};
		const promise = (async () => {
			const saved =
				isEdit && user
					? await updateUser(user.id, shared)
					: await createUser({ username: username.trim(), password, ...shared });

			onSaved();
			open = false;

			return saved;
		})();

		toast.promise(promise, {
			loading: t('features.users.form.saving'),
			success: t(
				isEdit ? 'features.users.message.updateSuccess' : 'features.users.message.createSuccess'
			),
			error: (error: unknown) => getUserErrorMessage(error)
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
			<Dialog.Title>
				{t(isEdit ? 'features.users.form.title.edit' : 'features.users.form.title.create')}
			</Dialog.Title>
		</Dialog.Header>
		<form
			id={formId}
			class="-mx-4 no-scrollbar flex min-h-0 flex-col gap-4 overflow-y-auto px-4"
			novalidate
			onsubmit={handleSubmit}
		>
			<Field.FieldGroup class="gap-4">
				<Field.Field data-invalid={Boolean(errors.username)}>
					<Field.FieldLabel for={`${formId}-username`}>
						{t('features.users.form.username')}
						<span class="text-destructive" aria-hidden="true">*</span>
					</Field.FieldLabel>
					<InputGroup.Root>
						<InputGroup.Input
							id={`${formId}-username`}
							maxlength={USERNAME_MAX_LENGTH}
							placeholder={t('features.users.form.usernamePlaceholder')}
							disabled={isEdit}
							aria-invalid={Boolean(errors.username)}
							bind:value={username}
						/>
						<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
							{username.length}/{USERNAME_MAX_LENGTH}
						</InputGroup.Addon>
					</InputGroup.Root>
					{#if errors.username}
						<Field.Error>{t('features.users.form.usernameInvalid')}</Field.Error>
					{:else if isEdit}
						<Field.Description>{t('features.users.form.usernameHint')}</Field.Description>
					{/if}
				</Field.Field>

				<Field.Field data-invalid={Boolean(errors.displayName)}>
					<Field.FieldLabel for={`${formId}-displayname`}>
						{t('features.users.form.displayName')}
						<span class="text-destructive" aria-hidden="true">*</span>
					</Field.FieldLabel>
					<InputGroup.Root>
						<InputGroup.Input
							id={`${formId}-displayname`}
							maxlength={DISPLAY_NAME_MAX_LENGTH}
							placeholder={t('features.users.form.displayNamePlaceholder')}
							aria-invalid={Boolean(errors.displayName)}
							bind:value={displayName}
						/>
						<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
							{displayName.length}/{DISPLAY_NAME_MAX_LENGTH}
						</InputGroup.Addon>
					</InputGroup.Root>
					{#if errors.displayName}
						<Field.Error>{t('features.users.form.displayNameInvalid')}</Field.Error>
					{/if}
				</Field.Field>

				<Field.Field data-invalid={Boolean(errors.email)}>
					<Field.FieldLabel for={`${formId}-email`}>
						{t('features.users.form.email')}
						<span class="text-destructive" aria-hidden="true">*</span>
					</Field.FieldLabel>
					<InputGroup.Root>
						<InputGroup.Input
							id={`${formId}-email`}
							type="email"
							maxlength={EMAIL_MAX_LENGTH}
							placeholder={t('features.users.form.emailPlaceholder')}
							aria-invalid={Boolean(errors.email)}
							bind:value={email}
						/>
						<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
							{email.length}/{EMAIL_MAX_LENGTH}
						</InputGroup.Addon>
					</InputGroup.Root>
					{#if errors.email}
						<Field.Error>{t('features.users.form.emailInvalid')}</Field.Error>
					{/if}
				</Field.Field>

				{#if !isEdit}
					<PasswordField
						label={t('features.users.form.password')}
						placeholder={t('features.users.form.passwordPlaceholder')}
						description={t('features.users.form.passwordHint')}
						error={errors.password
							? t(`features.users.form.password.${errors.password}`)
							: undefined}
						bind:value={password}
					/>
					<PasswordField
						label={t('features.users.form.confirmPassword')}
						placeholder={t('features.users.form.confirmPassword')}
						error={errors.confirmPassword
							? t('features.users.form.confirmPasswordMismatch')
							: undefined}
						bind:value={confirmPassword}
					/>
				{/if}

				<div
					class="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2"
				>
					<Field.FieldLabel for={`${formId}-status`}>
						{t('features.users.form.status')}
					</Field.FieldLabel>
					<Switch
						id={`${formId}-status`}
						aria-label={t('features.users.form.status')}
						disabled={isStatusLocked}
						checked={status === 'active'}
						onCheckedChange={(checked: boolean) => (status = checked ? 'active' : 'disabled')}
					/>
				</div>

				<Field.Field data-invalid={Boolean(errors.roleIds)}>
					<Field.FieldLabel>{t('features.users.form.roles')}</Field.FieldLabel>
					<Select.Root
						type="multiple"
						value={roleIds}
						items={roleSelectItems}
						onValueChange={(next: string[]) => (roleIds = next)}
					>
						<Select.Trigger
							class="w-full"
							aria-label={t('features.users.form.roles')}
							aria-invalid={Boolean(errors.roleIds)}
						>
							<Select.Value
								placeholder={roleState.current.isLoading
									? t('features.users.form.rolesPlaceholder')
									: roleOptions.length === 0
										? t('features.users.form.rolesEmpty')
										: t('features.users.form.rolesPlaceholder')}
							/>
							{#if roleState.current.isLoading}
								<Spinner class="size-4" />
							{/if}
						</Select.Trigger>
						<Select.Content>
							<Select.Group>
								{#each roleOptions as role (role.id)}
									<Select.Item value={role.id} label={role.name}>{role.name}</Select.Item>
								{/each}
							</Select.Group>
						</Select.Content>
					</Select.Root>
					{#if errors.roleIds}
						<Field.Error>{t('features.users.form.rolesMax')}</Field.Error>
					{/if}
				</Field.Field>

				<Field.Field>
					<Field.FieldLabel>{t('features.users.form.dept')}</Field.FieldLabel>
					<DeptTreeSelect
						ariaLabel={t('features.users.form.dept')}
						isLoading={deptTreeState.current.isLoading}
						tree={deptTreeState.current.data ?? []}
						value={deptId}
						onChange={(key: string) => (deptId = key)}
					/>
					<Field.Description>{t('features.users.form.deptHint')}</Field.Description>
				</Field.Field>

				<Field.Field data-invalid={Boolean(errors.postIds)}>
					<Field.FieldLabel>{t('features.users.form.posts')}</Field.FieldLabel>
					<Select.Root
						type="multiple"
						value={postIds}
						items={postSelectItems}
						onValueChange={(next: string[]) => (postIds = next)}
					>
						<Select.Trigger
							class="w-full"
							aria-label={t('features.users.form.posts')}
							aria-invalid={Boolean(errors.postIds)}
						>
							<Select.Value
								placeholder={postOptions.length === 0
									? t('features.users.form.postsEmpty')
									: t('features.users.form.postsPlaceholder')}
							/>
							{#if postsState.current.isLoading}
								<Spinner class="size-4" />
							{/if}
						</Select.Trigger>
						<Select.Content>
							<Select.Group>
								{#each postOptions as post (post.id)}
									<Select.Item
										value={post.id}
										label={post.name}
										disabled={post.status !== 'enabled'}
									>
										<span class="flex flex-col">
											<span>{post.name}</span>
											<span class="text-xs text-muted-foreground">{post.deptPath}</span>
										</span>
									</Select.Item>
								{/each}
							</Select.Group>
						</Select.Content>
					</Select.Root>
					{#if errors.postIds}
						<Field.Error>{t('features.users.form.postsMax')}</Field.Error>
					{/if}
					<Field.Description>{t('features.users.form.postsHint')}</Field.Description>
				</Field.Field>

				<Field.Field>
					<Field.FieldLabel>{t('features.users.form.mainPost')}</Field.FieldLabel>
					<Select.Root
						type="single"
						value={mainPostId}
						items={mainPostSelectItems}
						disabled={mainPostOptions.length === 0}
						allowDeselect
						onValueChange={(next: string) => (mainPostId = next ?? '')}
					>
						<Select.Trigger
							class="w-full"
							aria-label={t('features.users.form.mainPost')}
							disabled={mainPostOptions.length === 0}
						>
							<Select.Value placeholder={t('features.users.form.mainPostEmpty')} />
						</Select.Trigger>
						<Select.Content>
							<Select.Group>
								{#each mainPostOptions as post (post.id)}
									<Select.Item value={post.id} label={post.name}>{post.name}</Select.Item>
								{/each}
							</Select.Group>
						</Select.Content>
					</Select.Root>
					<Field.Description>{t('features.users.form.mainPostHint')}</Field.Description>
				</Field.Field>

				<Field.FieldGroup class="grid grid-cols-1 gap-4 sm:grid-cols-2">
					<Field.Field data-invalid={Boolean(errors.employeeNo)}>
						<Field.FieldLabel for={`${formId}-employeeNo`}>
							{t('features.users.form.employeeNo')}
						</Field.FieldLabel>
						<InputGroup.Root>
							<InputGroup.Input
								id={`${formId}-employeeNo`}
								maxlength={EMPLOYEE_NO_MAX_LENGTH}
								placeholder={t('features.users.form.employeeNoPlaceholder')}
								aria-invalid={Boolean(errors.employeeNo)}
								bind:value={employeeNo}
							/>
							<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
								{employeeNo.length}/{EMPLOYEE_NO_MAX_LENGTH}
							</InputGroup.Addon>
						</InputGroup.Root>
						{#if errors.employeeNo}
							<Field.Error>{t('features.users.form.employeeNoInvalid')}</Field.Error>
						{/if}
					</Field.Field>

					<Field.Field data-invalid={Boolean(errors.entryDate)}>
						<Field.FieldLabel for={`${formId}-entryDate`}>
							{t('features.users.form.entryDate')}
						</Field.FieldLabel>
						<Popover.Root bind:open={entryDatePickerOpen}>
							<Popover.Trigger>
								{#snippet child({ props })}
									<Button
										{...props}
										id={`${formId}-entryDate`}
										type="button"
										variant="outline"
										aria-invalid={Boolean(errors.entryDate)}
										class={cn(
											'w-full justify-start font-normal',
											!entryDateValue && 'text-muted-foreground'
										)}
									>
										<CalendarIcon data-icon="inline-start" />
										{entryDateText}
									</Button>
								{/snippet}
							</Popover.Trigger>
							<Popover.Content class="w-auto gap-0 overflow-hidden p-0" align="start">
								<Calendar
									type="single"
									value={entryDateValue}
									locale={languageStore.language}
									captionLayout="dropdown"
									onValueChange={(value: DateValue | undefined) => {
										entryDate = value ? value.toString() : '';
										entryDatePickerOpen = false;
									}}
								/>
								{#if entryDateValue}
									<div class="border-t border-border p-1">
										<Button
											type="button"
											variant="ghost"
											size="sm"
											class="w-full"
											onclick={() => {
												entryDate = '';
												entryDatePickerOpen = false;
											}}
										>
											{t('features.users.form.entryDateClear')}
										</Button>
									</div>
								{/if}
							</Popover.Content>
						</Popover.Root>
						{#if errors.entryDate}
							<Field.Error>{t('features.users.form.entryDateInvalid')}</Field.Error>
						{/if}
					</Field.Field>
				</Field.FieldGroup>

				<Field.FieldGroup class="grid grid-cols-1 gap-4 sm:grid-cols-2">
					<Field.Field>
						<Field.FieldLabel>{t('features.users.form.employmentStatus')}</Field.FieldLabel>
						<Select.Root
							type="single"
							value={employmentStatus}
							items={employmentItems}
							onValueChange={(next: string) =>
								(employmentStatus = next === 'resigned' ? 'resigned' : 'employed')}
						>
							<Select.Trigger class="w-full" aria-label={t('features.users.form.employmentStatus')}>
								<Select.Value placeholder={t('features.users.employment.employed')} />
							</Select.Trigger>
							<Select.Content>
								<Select.Group>
									{#each employmentItems as item (item.value)}
										<Select.Item value={item.value} label={item.label}>{item.label}</Select.Item>
									{/each}
								</Select.Group>
							</Select.Content>
						</Select.Root>
					</Field.Field>

					<Field.Field>
						<Field.FieldLabel>{t('features.users.form.gender')}</Field.FieldLabel>
						<Select.Root
							type="single"
							value={gender}
							items={genderItems}
							allowDeselect
							onValueChange={(next: string) => (gender = next ?? '')}
						>
							<Select.Trigger class="w-full" aria-label={t('features.users.form.gender')}>
								<Select.Value placeholder={t('features.users.gender.unset')} />
							</Select.Trigger>
							<Select.Content>
								<Select.Group>
									{#each genderItems as item (item.value)}
										<Select.Item value={item.value} label={item.label}>{item.label}</Select.Item>
									{/each}
								</Select.Group>
							</Select.Content>
						</Select.Root>
					</Field.Field>
				</Field.FieldGroup>
			</Field.FieldGroup>
		</form>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => (open = false)}>{t('common.cancel')}</Button>
			<Button type="submit" form={formId} disabled={isPending}>
				{#if isPending}
					<Spinner data-icon="inline-start" />
					{t('features.users.form.saving')}
				{:else}
					{t('common.confirm')}
				{/if}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
