<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { fromStore, toStore } from 'svelte/store';
	import { goto } from '$app/navigation';
	import { page as appPage } from '$app/state';
	import { SvelteURLSearchParams } from 'svelte/reactivity';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ArrowRight from '@lucide/svelte/icons/arrow-right';
	import X from '@lucide/svelte/icons/x';
	import type { Notice } from '#lib/api-types.js';
	import EmptyContent from '#lib/components/common/empty-content.svelte';
	import ErrorContent from '#lib/components/common/error-content.svelte';
	import UserInfo from '#lib/components/user-info.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Select from '#lib/components/ui/select/index.js';
	import { Separator } from '#lib/components/ui/separator/index.js';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import DataTableSearch from '#lib/components/common/data-table/data-table-search.svelte';
	import { t } from '#lib/i18n/index.js';
	import { cn } from '#lib/utils.js';
	import { useListQuery } from '#lib/list/use-list-query.svelte.js';
	import { fetchNoticeDetail } from './notice-api.js';
	import { sanitizeNoticeHtml } from './sanitize.js';
	import { formatDateTime, formatRelativeTime } from '#lib/format-date.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';
	import { queryClient } from '#lib/query-client.js';
	import { myNoticesListStore } from './my-notices-list-store.svelte.js';

	/**
	 * 我的公告页（对齐 React 端 MyNoticesPage，契约 v1.7.0）：左列表 + 右详情双栏。
	 *
	 * - 列表：服务端分页（keyword / readStatus 筛选，置顶在前），选中态由 URL Query
	 *   `noticeId` 驱动（刷新 / 分享 / 前进后退稳定）；
	 * - 详情：按选中 id 拉取（进详情服务端自动记已读），正文 DOMPurify 消毒渲染；
	 * - 首次进入自动选中首条；关闭详情后不自动回选，直到点击列表或 URL 指定。
	 */
	type MyNoticeReadStatus = 'all' | 'read' | 'unread';

	const list = useListQuery<Notice, { readStatus: MyNoticeReadStatus }>({
		store: myNoticesListStore,
		queryKeyPrefix: ['my-notices'],
		path: '/notices/mine',
		searchParam: 'keyword',
		buildFilters: (f) => (f.readStatus === 'all' ? {} : { readStatus: f.readStatus })
	});

	const notices = $derived(list.data);
	const pagination = $derived(list.pagination);
	const page = $derived(myNoticesListStore.page);
	const search = $derived(myNoticesListStore.search);
	const filters = $derived(myNoticesListStore.filters);
	const readStatus = $derived(filters.readStatus);

	// 搜索输入框：可写 derived 跟随列表 store 的 search（用户输入覆盖，store 变化时回填）
	let searchInput = $derived(search);
	let isDetailClosed = $state(false);
	let pendingNoticeId: string | null | undefined = undefined;

	// SvelteKit 3 浅路由语义：page.url 始终是实际渲染页面的地址，
	// goto(..., { shallow: true }) 后的用户可见地址在 page.shallow.url（未进入浅路由时为 null）
	const visibleUrl = $derived(appPage.shallow?.url ?? appPage.url);
	const isMyNoticesRoute = $derived(visibleUrl.pathname === '/my-notices');
	const urlNoticeId = $derived(isMyNoticesRoute ? visibleUrl.searchParams.get('noticeId') : null);

	$effect(() => {
		if (urlNoticeId) {
			isDetailClosed = false;
		}
	});

	const selectedNoticeId = $derived.by<string | null>(() => {
		if (urlNoticeId && notices.some((notice) => notice.id === urlNoticeId)) {
			return urlNoticeId;
		}

		if (isDetailClosed) {
			return null;
		}

		return notices[0]?.id ?? null;
	});

	const selectedNotice = $derived(notices.find((notice) => notice.id === selectedNoticeId) ?? null);

	function updateSelectedNotice(noticeId: string | null) {
		// KeepAlive 转场守卫：路由已不在本页时必须忽略一切 URL 回写
		if (appPage.url.pathname !== '/my-notices') return;

		isDetailClosed = noticeId === null;
		pendingNoticeId = noticeId;
		const params = new SvelteURLSearchParams(visibleUrl.searchParams.toString());

		if (noticeId) {
			params.set('noticeId', noticeId);
		} else {
			params.delete('noticeId');
		}

		const qs = params.toString();

		void goto(`/my-notices${qs ? `?${qs}` : ''}`, {
			replace: true,
			shallow: true,
			reset: false
		}).finally(() => {
			if (pendingNoticeId === noticeId) pendingNoticeId = undefined;
		});
	}

	// URL Query 与自动选中同步
	$effect(() => {
		if (appPage.url.pathname !== '/my-notices') return;
		// 首次列表尚未返回时不要用空数据清掉 URL 中有效的 noticeId
		if (list.isLoading) return;
		// goto 的 URL 更新是异步的：选中的同步回写尚未落定前跳过，避免被旧 URL 反向覆盖
		if (pendingNoticeId !== undefined) return;

		if (notices.length === 0) {
			if (urlNoticeId) updateSelectedNotice(null);

			return;
		}

		if (!selectedNoticeId) return;
		if (selectedNoticeId !== urlNoticeId) {
			updateSelectedNotice(selectedNoticeId);
		}
	});

	const detailOptions = toStore(() => ({
		queryKey: ['notices', 'detail', selectedNoticeId ?? ''],
		queryFn: () => fetchNoticeDetail(selectedNoticeId ?? ''),
		enabled: Boolean(selectedNoticeId),
		staleTime: 0
	}));
	const detailQuery = createQuery(detailOptions);
	const detailState = fromStore(detailQuery);
	const detail = $derived(detailState.current.data ?? null);
	const sanitizedContent = $derived(sanitizeNoticeHtml(detail?.content ?? ''));

	// 进详情自动记已读后，列表与通知需刷新（公告列表行 myReadAt 才能转为已读）
	$effect(() => {
		const id = selectedNoticeId;
		const myReadAt = detailState.current.data?.myReadAt;
		const listedReadAt = selectedNotice?.myReadAt;

		if (!id || !myReadAt || listedReadAt) return;
		void queryClient.invalidateQueries({ queryKey: ['my-notices'] });
		void queryClient.invalidateQueries({ queryKey: ['notifications'] });
	});

	const readStatusOptions = $derived([
		{ value: 'all', label: t('features.myNotices.filter.all') },
		{ value: 'unread', label: t('features.myNotices.filter.unread') },
		{ value: 'read', label: t('features.myNotices.filter.read') }
	]);

	function applySearch() {
		myNoticesListStore.setSearch(searchInput.trim());
	}

	function clearSearch() {
		searchInput = '';
		myNoticesListStore.setSearch('');
	}

	const totalPages = $derived(
		Math.max(1, Math.ceil((pagination.total || 0) / Math.max(pagination.pageSize, 1)))
	);
	const canPrev = $derived(pagination.page > 1);
	const canNext = $derived(pagination.page < totalPages);

	const currentIndex = $derived(
		selectedNoticeId ? notices.findIndex((notice) => notice.id === selectedNoticeId) : -1
	);
	const prevNoticeId = $derived(currentIndex > 0 ? (notices[currentIndex - 1]?.id ?? null) : null);
	const nextNoticeId = $derived(
		currentIndex >= 0 && currentIndex < notices.length - 1
			? (notices[currentIndex + 1]?.id ?? null)
			: null
	);

	const emptyDescription = $derived(
		readStatus === 'unread'
			? t('features.myNotices.empty.unread')
			: readStatus === 'read'
				? t('features.myNotices.empty.read')
				: search
					? t('features.myNotices.empty.search')
					: t('features.myNotices.empty.all')
	);
</script>

<div class="flex h-full min-h-0 flex-col overflow-hidden bg-background lg:flex-row">
	<!-- 左栏：筛选 + 列表 + 翻页 -->
	<div
		class="flex h-[44%] min-h-80 flex-col border-b border-border bg-background lg:h-full lg:w-90 lg:min-w-90 lg:border-r lg:border-b-0"
	>
		<div class="relative shrink-0 border-b border-border p-3.5">
			<div class="flex items-center gap-2">
				<Select.Root
					type="single"
					value={readStatus}
					items={readStatusOptions}
					onValueChange={(next: string) =>
						myNoticesListStore.setFilters({ readStatus: next as MyNoticeReadStatus })}
				>
					<Select.Trigger
						class="w-32 shrink-0"
						aria-label={t('features.myNotices.filter.readStatus')}
					>
						<Select.Value />
					</Select.Trigger>
					<Select.Content>
						<Select.Group>
							{#each readStatusOptions as option (option.value)}
								<Select.Item value={option.value} label={option.label}>
									{option.label}
								</Select.Item>
							{/each}
						</Select.Group>
					</Select.Content>
				</Select.Root>
				<DataTableSearch
					class="min-w-0 flex-1"
					placeholder={t('features.myNotices.search.placeholder')}
					ariaLabel={t('features.myNotices.search.placeholder')}
					bind:value={searchInput}
					onsubmit={applySearch}
					onclear={clearSearch}
				/>
			</div>

			{#if list.isFetching && !list.isLoading}
				<div
					class="absolute inset-x-0 bottom-0 h-px overflow-hidden bg-primary/20"
					aria-label={t('common.loading')}
				>
					<Skeleton class="h-full w-1/3 rounded-none bg-primary" />
				</div>
			{/if}
		</div>

		<div class="min-h-0 flex-1 overflow-y-auto">
			{#if list.isLoading}
				<div aria-hidden="true" class="flex flex-col divide-y divide-border">
					{#each Array.from({ length: 5 }, (_, index) => index) as index (index)}
						<div class="px-4 py-4">
							<div class="flex items-center justify-between gap-4">
								<div class="flex min-w-0 items-center gap-3">
									<Skeleton class="size-9 rounded-full" />
									<div class="flex flex-col gap-1.5">
										<Skeleton class="h-4 w-24 rounded-md" />
										<Skeleton class="h-3 w-32 rounded-md" />
									</div>
								</div>
								<Skeleton class="h-3 w-16 rounded-md" />
							</div>
							<Skeleton class="mt-3 h-4 w-5/6 rounded-md" />
							<Skeleton class="mt-2 h-3 w-2/3 rounded-md" />
						</div>
					{/each}
				</div>
			{:else if list.isError}
				<div class="flex h-full items-center justify-center px-6 py-10">
					<ErrorContent title={t('common.loadError')}>
						{#snippet action()}
							<Button size="sm" onclick={() => void list.refetch()}>{t('common.retry')}</Button>
						{/snippet}
					</ErrorContent>
				</div>
			{:else if notices.length === 0}
				<div class="flex h-full items-center justify-center px-6 py-10">
					<EmptyContent
						title={t('features.myNotices.empty.title')}
						description={emptyDescription}
					/>
				</div>
			{:else}
				<div class="flex w-full flex-col divide-y divide-border">
					{#each notices as notice (notice.id)}
						{@const isRead = Boolean(notice.myReadAt)}
						{@const isSelected = notice.id === selectedNoticeId}
						<Button
							type="button"
							variant="ghost"
							size="sm"
							class={cn(
								'h-auto w-full flex-col items-start justify-start gap-2.5 rounded-none border-l-2 border-l-transparent px-4 py-4 text-start font-normal whitespace-normal hover:bg-muted/50',
								isSelected && 'border-l-primary bg-accent/40'
							)}
							aria-current={isSelected ? 'true' : undefined}
							onclick={() => updateSelectedNotice(notice.id)}
						>
							<div class="flex items-center justify-between gap-3">
								<UserInfo
									class="min-w-0 flex-1"
									user={notice.publisherId && notice.publisherName
										? {
												username: notice.publisherName,
												displayName: notice.publisherName,
												email: notice.publisherEmail,
												avatar: notice.publisherAvatar
											}
										: null}
								/>
								<div class="flex shrink-0 items-center gap-2">
									{#if !isRead}
										<span aria-hidden="true" class="size-2 rounded-full bg-primary"></span>
									{/if}
									<span class="text-xs text-muted-foreground">
										{formatRelativeTime(notice.publishTime, languageStore.language)}
									</span>
								</div>
							</div>

							<p
								class={cn(
									'line-clamp-2 text-sm leading-6',
									isRead ? 'font-medium' : 'font-semibold'
								)}
							>
								{notice.title}
							</p>

							<div class="flex items-center justify-between gap-2">
								<p class="line-clamp-1 text-xs text-muted-foreground">
									{isRead && notice.myReadAt
										? t('features.myNotices.status.readAt', {
												time: formatDateTime(notice.myReadAt, languageStore.language)
											})
										: t('features.myNotices.status.unreadHint')}
								</p>
								{#if notice.isTop}
									<Badge class="shrink-0" variant="secondary">
										{t('features.notices.status.top')}
									</Badge>
								{/if}
							</div>
						</Button>
					{/each}
				</div>
			{/if}
		</div>

		<div class="flex shrink-0 items-center justify-between gap-3 border-t border-border px-4 py-3">
			<span class="text-xs text-muted-foreground">
				{t('features.myNotices.pagination', { page: pagination.page, total: totalPages })}
			</span>
			<div class="flex items-center gap-2">
				<Button
					variant="ghost"
					size="icon-sm"
					aria-label={t('features.myNotices.paginationPrev')}
					disabled={!canPrev || list.isFetching}
					onclick={() => myNoticesListStore.setPage(page - 1)}
				>
					<ArrowLeft />
				</Button>
				<Button
					variant="ghost"
					size="icon-sm"
					aria-label={t('features.myNotices.paginationNext')}
					disabled={!canNext || list.isFetching}
					onclick={() => myNoticesListStore.setPage(page + 1)}
				>
					<ArrowRight />
				</Button>
			</div>
		</div>
	</div>

	<!-- 右栏：公告详情 -->
	<div class="min-h-0 min-w-0 flex-1 bg-background">
		{#if !selectedNoticeId}
			<div class="flex h-full items-center justify-center px-6 py-10">
				<EmptyContent
					title={t('features.myNotices.empty.selectTitle')}
					description={t('features.myNotices.empty.selectHint')}
				/>
			</div>
		{:else if detailState.current.isLoading}
			<div aria-hidden="true" class="flex h-full min-h-0 flex-col">
				<div class="flex items-center justify-between gap-3 px-5 py-4 md:px-6">
					<div class="flex min-w-0 items-center gap-3">
						<Skeleton class="size-8 rounded-full" />
						<Skeleton class="h-5 w-64 rounded-md" />
					</div>
					<div class="flex items-center gap-2">
						<Skeleton class="h-8 w-20 rounded-full" />
						<Skeleton class="h-8 w-20 rounded-full" />
					</div>
				</div>
				<Separator />
				<div class="flex items-center justify-between gap-4 px-5 py-4 md:px-6">
					<div class="flex min-w-0 items-center gap-3">
						<Skeleton class="size-10 rounded-full" />
						<div class="flex flex-col gap-1.5">
							<Skeleton class="h-4 w-28 rounded-md" />
							<Skeleton class="h-3 w-44 rounded-md" />
						</div>
					</div>
					<Skeleton class="h-3 w-16 rounded-md" />
				</div>
				<Separator />
				<div class="flex-1 px-5 py-5 md:px-6">
					<div class="flex flex-col gap-3">
						<Skeleton class="h-4 w-3/4 rounded-md" />
						<Skeleton class="h-4 w-full rounded-md" />
						<Skeleton class="h-4 w-5/6 rounded-md" />
						<Skeleton class="h-4 w-2/3 rounded-md" />
					</div>
				</div>
			</div>
		{:else if detailState.current.isError || !detail}
			<div class="flex h-full items-center justify-center px-6 py-10">
				<ErrorContent
					title={t('features.notices.detail.notVisibleTitle')}
					description={t('features.notices.detail.notVisible')}
				>
					{#snippet action()}
						<Button size="sm" onclick={() => void detailState.current.refetch()}>
							{t('common.retry')}
						</Button>
					{/snippet}
				</ErrorContent>
			</div>
		{:else}
			<div class="flex h-full min-h-0 flex-col">
				<div class="flex items-center justify-between gap-4 px-5 py-4 md:px-6">
					<div class="flex min-w-0 items-center gap-2">
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label={t('common.close')}
							class="shrink-0"
							onclick={() => updateSelectedNotice(null)}
						>
							<X />
						</Button>
						<h2 class="min-w-0 flex-1 truncate text-lg font-semibold">{detail.title}</h2>
					</div>

					<div class="flex shrink-0 items-center gap-2">
						<Button
							size="sm"
							variant="outline"
							disabled={!prevNoticeId}
							onclick={() => updateSelectedNotice(prevNoticeId)}
						>
							<ArrowLeft data-icon="inline-start" />
							{t('features.myNotices.detail.prev')}
						</Button>
						<Button
							size="sm"
							variant="outline"
							disabled={!nextNoticeId}
							onclick={() => updateSelectedNotice(nextNoticeId)}
						>
							{t('features.myNotices.detail.next')}
							<ArrowRight data-icon="inline-end" />
						</Button>
					</div>
				</div>

				<Separator />

				<div class="flex items-center justify-between gap-4 px-5 py-4 md:px-6">
					<UserInfo
						class="min-w-0 flex-1"
						user={detail.publisherId && detail.publisherName
							? {
									username: detail.publisherName,
									displayName: detail.publisherName,
									email: detail.publisherEmail,
									avatar: detail.publisherAvatar
								}
							: null}
					/>
					<span class="shrink-0 text-right text-xs text-muted-foreground">
						{formatRelativeTime(detail.publishTime, languageStore.language)}
					</span>
				</div>

				<Separator />

				<div class="min-h-0 flex-1 overflow-y-auto px-5 py-5 md:px-6">
					{#if detail.content}
						<div class="notice-prose text-sm leading-7">
							<!-- eslint-disable-next-line svelte/no-at-html-tags -- 内容来自 Tiptap 编辑并经 DOMPurify 消毒（sanitizeNoticeHtml） -->
							{@html sanitizedContent}
						</div>
					{:else}
						<p class="text-sm leading-7">{detail.title}</p>
					{/if}
				</div>
			</div>
		{/if}
	</div>
</div>
