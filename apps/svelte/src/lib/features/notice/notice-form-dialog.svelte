<script lang="ts">
	import { z } from 'zod';
	import { toast } from 'svelte-sonner';
	import { createQuery } from '@tanstack/svelte-query';
	import { fromStore, toStore } from 'svelte/store';
	import type { DeptTreeNode, NoticeDetail, NoticeScope, Post, User } from '#lib/api-types.js';
	import { createNotice, fetchNoticeDetail, updateNotice } from './notice-api.js';
	import { fetchApiList } from '#lib/api-client.js';
	import { toISOWithOffset } from '#lib/notice-datetime.js';
	import NoticeScopeSelector from './notice-scope-selector.svelte';
	import RichTextEditor from './rich-text-editor.svelte';
	import * as Dialog from '#lib/components/ui/dialog/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Field from '#lib/components/ui/field/index.js';
	import * as InputGroup from '#lib/components/ui/input-group/index.js';
	import { Input } from '#lib/components/ui/input/index.js';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { t } from '#lib/i18n/index.js';

	/**
	 * 公告发布/编辑弹窗（对齐 React 端 NoticeFormDialog，契约 v1.7.0）。
	 *
	 * - 内容为 Tiptap 富文本（RichTextEditor，提交 HTML）；
	 * - 发布范围三粒度并集（NoticeScopeSelector，三类目标分别受控）；
	 * - 发布时间用原生 datetime-local 输入（本地分钟值，提交转带时区偏移 ISO）；
	 *   缺省 = 立即发布；未来时间 = 定时草稿；
	 * - 编辑态按 noticeId 拉取详情（含 scopes）后一次性回填。
	 */
	type NoticeFormMode = 'create' | 'edit';

	const TITLE_MAX_LENGTH = 50;
	const SCOPE_PAGE_SIZE = 50;

	const noticeFormSchema = z
		.object({
			title: z.string().trim().min(1).max(TITLE_MAX_LENGTH),
			content: z.string().trim().min(1),
			scopeDeptIds: z.array(z.string()),
			scopePostIds: z.array(z.string()),
			scopeUserIds: z.array(z.string()),
			isTop: z.boolean(),
			publishDate: z.string()
		})
		.refine((v) => !v.publishDate || Boolean(toISOWithOffset(v.publishDate)), {
			message: 'publishDateInvalid',
			path: ['publishDate']
		})
		.refine((v) => v.scopeDeptIds.length + v.scopePostIds.length + v.scopeUserIds.length > 0, {
			message: 'scopeRequired',
			path: ['scopeDeptIds']
		});

	/** ISO 时间戳 → 本地 "YYYY-MM-DDTHH:mm"（datetime-local 受控值） */
	function toLocalMinuteInput(iso: string | null | undefined): string {
		if (!iso) return '';
		const d = new Date(iso);

		if (Number.isNaN(d.getTime())) return '';
		const pad = (n: number) => String(n).padStart(2, '0');

		return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
	}

	let {
		open = $bindable(false),
		mode,
		noticeId,
		tree,
		onSaved
	}: {
		open?: boolean;
		mode: NoticeFormMode;
		/** edit：被编辑公告的 id（详情由内部拉取）；create：null */
		noticeId: string | null;
		/** 全量组织树（范围选择器数据源） */
		tree: DeptTreeNode[];
		onSaved: (notice: NoticeDetail, mode: NoticeFormMode) => void;
	} = $props();

	const formId = $props.id();
	const isEdit = $derived(mode === 'edit');

	// 编辑态拉详情（含 scopes）：列表行 Notice 不带范围明细
	const detailOptions = toStore(() => ({
		queryKey: ['notices', 'detail', noticeId ?? ''],
		queryFn: () => fetchNoticeDetail(noticeId ?? ''),
		enabled: isEdit && open && Boolean(noticeId),
		staleTime: 0
	}));
	const detailQuery = createQuery(detailOptions);
	const detailState = fromStore(detailQuery);
	const detail = $derived<NoticeDetail | null>(detailState.current.data ?? null);
	const detailLoading = $derived(isEdit && Boolean(open) && detailState.current.isLoading);

	let title = $state('');
	let content = $state('');
	let scopeDeptIds = $state<string[]>([]);
	let scopePostIds = $state<string[]>([]);
	let scopeUserIds = $state<string[]>([]);
	let isTop = $state(false);
	let publishDate = $state('');
	let errors = $state<Record<string, string>>({});
	let isPending = $state(false);
	let prefilled = $state(false);

	// 候选数据源：岗位 + 人员（分页 50，可点「加载更多」续拉）
	let postOptions = $state<{ id: string; name: string; deptPath: string; status: string }[]>([]);
	let postsTotal = $state(0);
	let postsLoading = $state(false);
	let postsLoadingMore = $state(false);
	let userOptions = $state<Pick<User, 'id' | 'username' | 'displayName' | 'avatar'>[]>([]);
	let usersTotal = $state(0);
	let usersLoading = $state(false);
	let usersLoadingMore = $state(false);

	const postsHasMore = $derived(postOptions.length < postsTotal);
	const usersHasMore = $derived(userOptions.length < usersTotal);

	async function loadPosts(page: number) {
		if (page === 1) {
			postsLoading = true;
		} else {
			postsLoadingMore = true;
		}

		try {
			const result = await fetchApiList<Post>('/org/posts', {
				page,
				pageSize: SCOPE_PAGE_SIZE
			});
			const mapped = result.data.map((post) => ({
				id: post.id,
				name: post.name,
				deptPath: post.deptPath ?? '',
				status: post.status
			}));

			postOptions = page === 1 ? mapped : [...postOptions, ...mapped];
			postsTotal = result.pagination.total;
		} catch {
			// 候选项加载失败不阻塞其余字段；下拉保持已有内容
		} finally {
			postsLoading = false;
			postsLoadingMore = false;
		}
	}

	async function loadUsers(page: number) {
		if (page === 1) {
			usersLoading = true;
		} else {
			usersLoadingMore = true;
		}

		try {
			const result = await fetchApiList<User>('/users', { page, pageSize: SCOPE_PAGE_SIZE });
			const mapped = result.data.map((user) => ({
				id: user.id,
				username: user.username,
				displayName: user.displayName,
				avatar: user.avatar
			}));

			userOptions = page === 1 ? mapped : [...userOptions, ...mapped];
			usersTotal = result.pagination.total;
		} catch {
			// 同上
		} finally {
			usersLoading = false;
			usersLoadingMore = false;
		}
	}

	// 弹窗打开时重置表单与候选状态
	$effect(() => {
		void noticeId;
		void mode;

		if (!open) return;

		title = '';
		content = '';
		scopeDeptIds = [];
		scopePostIds = [];
		scopeUserIds = [];
		isTop = false;
		publishDate = '';
		errors = {};
		isPending = false;
		prefilled = false;
		postOptions = [];
		postsTotal = 0;
		userOptions = [];
		usersTotal = 0;
		void loadPosts(1);
		void loadUsers(1);
	});

	// 详情异步到达后一次性回填
	$effect(() => {
		if (!open || !isEdit || !detail || !noticeId || detail.id !== noticeId || prefilled) return;
		prefilled = true;
		title = detail.title;
		content = detail.content ?? '';
		scopeDeptIds = detail.scopes
			.filter((scope) => scope.scopeType === 'dept')
			.map((scope) => scope.targetId);
		scopePostIds = detail.scopes
			.filter((scope) => scope.scopeType === 'post')
			.map((scope) => scope.targetId);
		scopeUserIds = detail.scopes
			.filter((scope) => scope.scopeType === 'user')
			.map((scope) => scope.targetId);
		isTop = detail.isTop;
		publishDate = toLocalMinuteInput(detail.publishTime);
	});

	function handlePublishDateInput(event: Event) {
		const target = event.currentTarget as HTMLInputElement;

		publishDate = target.value;
		if (errors.publishDate) {
			errors = { ...errors, publishDate: '' };
		}
	}

	function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		if (isPending || detailLoading) return;

		const parsed = noticeFormSchema.safeParse({
			title,
			content,
			scopeDeptIds,
			scopePostIds,
			scopeUserIds,
			isTop,
			publishDate
		});

		if (!parsed.success) {
			const next: Record<string, string> = {};

			for (const issue of parsed.error.issues) {
				const path = String(issue.path[0] ?? '');

				if (path === 'scopeDeptIds' || issue.message === 'scopeRequired') {
					next.scope = issue.message;
				} else if (path === 'publishDate') {
					next.publishDate = issue.message;
				} else if (path && !next[path]) {
					next[path] = issue.message;
				}
			}

			errors = next;

			return;
		}

		errors = {};
		isPending = true;

		const values = parsed.data;
		// 范围三粒度并集：选择器按类型分组，直接合成目标数组
		const scopeTargets: NoticeScope[] = [
			...values.scopeDeptIds.map((targetId) => ({
				scopeType: 'dept' as const,
				targetId,
				targetName: null
			})),
			...values.scopePostIds.map((targetId) => ({
				scopeType: 'post' as const,
				targetId,
				targetName: null
			})),
			...values.scopeUserIds.map((targetId) => ({
				scopeType: 'user' as const,
				targetId,
				targetName: null
			}))
		];
		const payload = {
			title: values.title,
			content: values.content,
			scopeTargets,
			isTop: values.isTop,
			publishTime: toISOWithOffset(values.publishDate) || null
		};
		const promise = (async () => {
			const saved = isEdit ? await updateNotice(noticeId!, payload) : await createNotice(payload);

			onSaved(saved, mode);
			open = false;

			return saved;
		})();

		toast.promise(promise, {
			loading: t('features.notices.form.saving'),
			success: t(isEdit ? 'features.notices.message.updated' : 'features.notices.message.created'),
			error: (error: unknown) => (error instanceof Error ? error.message : String(error))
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
		class="max-h-[90vh] grid-rows-[auto_minmax(0,1fr)_auto] sm:max-w-2xl"
		closeLabel={t('common.close')}
		onEscapeKeydown={(event: KeyboardEvent) => event.preventDefault()}
		onInteractOutside={(event: PointerEvent) => event.preventDefault()}
	>
		<Dialog.Header>
			<Dialog.Title>
				{t(isEdit ? 'features.notices.form.title.edit' : 'features.notices.form.title.create')}
			</Dialog.Title>
		</Dialog.Header>

		{#if detailLoading}
			<!-- 逼真骨架屏：对齐表单实际布局（标题/编辑器/范围/双列行） -->
			<div
				aria-hidden="true"
				class="-mx-4 no-scrollbar flex min-h-0 flex-col gap-4 overflow-y-auto px-4"
			>
				<Skeleton class="h-10 w-full rounded-lg" />
				<div class="flex flex-col gap-2">
					<Skeleton class="h-7 w-48 rounded-lg" />
					<Skeleton class="h-40 w-full rounded-lg" />
				</div>
				<Skeleton class="h-16 w-full rounded-lg" />
				<div class="grid grid-cols-1 gap-4 sm:grid-cols-2">
					<Skeleton class="h-12 w-full rounded-lg" />
					<Skeleton class="h-12 w-full rounded-lg" />
				</div>
			</div>
		{:else}
			<form
				id={formId}
				class="-mx-4 no-scrollbar flex min-h-0 flex-col gap-4 overflow-y-auto px-4"
				novalidate
				onsubmit={handleSubmit}
			>
				<Field.FieldGroup class="gap-4">
					<Field.Field data-invalid={Boolean(errors.title)}>
						<Field.FieldLabel for={`${formId}-title`}>
							{t('features.notices.form.title')}
							<span class="text-destructive" aria-hidden="true">*</span>
						</Field.FieldLabel>
						<InputGroup.Root>
							<InputGroup.Input
								id={`${formId}-title`}
								maxlength={TITLE_MAX_LENGTH}
								placeholder={t('features.notices.form.titlePlaceholder')}
								aria-invalid={Boolean(errors.title)}
								bind:value={title}
								oninput={() => {
									if (errors.title) errors = { ...errors, title: '' };
								}}
							/>
							<InputGroup.Addon align="inline-end" class="text-xs text-muted-foreground">
								{title.length}/{TITLE_MAX_LENGTH}
							</InputGroup.Addon>
						</InputGroup.Root>
						{#if errors.title}
							<Field.Error>{t('features.notices.form.titleInvalid')}</Field.Error>
						{/if}
					</Field.Field>

					<Field.Field data-invalid={Boolean(errors.content)}>
						<Field.FieldLabel>
							{t('features.notices.form.content')}
							<span class="text-destructive" aria-hidden="true">*</span>
						</Field.FieldLabel>
						<RichTextEditor
							ariaLabel={t('features.notices.form.content')}
							bind:value={content}
							onChange={(html: string) => {
								content = html;
								if (errors.content) errors = { ...errors, content: '' };
							}}
						/>
						{#if errors.content}
							<Field.Error>{t('features.notices.form.contentRequired')}</Field.Error>
						{/if}
					</Field.Field>

					<Field.Field data-invalid={Boolean(errors.scope)}>
						<Field.FieldLabel>
							{t('features.notices.form.scope')}
							<span class="text-destructive" aria-hidden="true">*</span>
						</Field.FieldLabel>
						<NoticeScopeSelector
							deptIds={scopeDeptIds}
							postIds={scopePostIds}
							userIds={scopeUserIds}
							onDeptIdsChange={(ids: string[]) => {
								scopeDeptIds = ids;
								if (errors.scope) errors = { ...errors, scope: '' };
							}}
							onPostIdsChange={(ids: string[]) => {
								scopePostIds = ids;
								if (errors.scope) errors = { ...errors, scope: '' };
							}}
							onUserIdsChange={(ids: string[]) => {
								scopeUserIds = ids;
								if (errors.scope) errors = { ...errors, scope: '' };
							}}
							{tree}
							posts={postOptions}
							postsPaging={{
								hasMore: postsHasMore,
								loading: postsLoadingMore || postsLoading,
								loadMore: () => {
									if (postsHasMore && !postsLoadingMore) {
										void loadPosts(Math.floor(postOptions.length / SCOPE_PAGE_SIZE) + 1);
									}
								}
							}}
							users={userOptions}
							{usersLoading}
							usersPaging={{
								hasMore: usersHasMore,
								loading: usersLoadingMore || usersLoading,
								loadMore: () => {
									if (usersHasMore && !usersLoadingMore) {
										void loadUsers(Math.floor(userOptions.length / SCOPE_PAGE_SIZE) + 1);
									}
								}
							}}
							isError={Boolean(errors.scope)}
						/>
					</Field.Field>

					<Field.Field data-invalid={Boolean(errors.publishDate)}>
						<Field.FieldLabel for={`${formId}-publish`}>
							{t('features.notices.form.publishTime')}
						</Field.FieldLabel>
						<Input
							id={`${formId}-publish`}
							type="datetime-local"
							aria-label={t('features.notices.form.publishTime')}
							aria-invalid={Boolean(errors.publishDate)}
							value={publishDate}
							oninput={handlePublishDateInput}
						/>
						{#if errors.publishDate}
							<Field.Error>{t('features.notices.form.publishTimeInvalid')}</Field.Error>
						{:else}
							<Field.Description>
								{t('features.notices.form.publishTimeHint')}
							</Field.Description>
						{/if}
					</Field.Field>

					<div
						class="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2"
					>
						<Field.FieldLabel for={`${formId}-is-top`}>
							{t('features.notices.form.isTop')}
						</Field.FieldLabel>
						<Switch
							id={`${formId}-is-top`}
							aria-label={t('features.notices.form.isTop')}
							bind:checked={isTop}
						/>
					</div>
				</Field.FieldGroup>
			</form>
		{/if}

		<Dialog.Footer>
			<Button variant="outline" onclick={() => (open = false)}>{t('common.cancel')}</Button>
			<Button type="submit" form={formId} disabled={isPending || detailLoading}>
				{#if isPending}
					<Spinner data-icon="inline-start" />
					{t('features.notices.form.saving')}
				{:else}
					{t('common.confirm')}
				{/if}
			</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
