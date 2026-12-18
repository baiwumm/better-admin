<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { fromStore, toStore } from 'svelte/store';
	import { toast } from 'svelte-sonner';
	import BellRing from '@lucide/svelte/icons/bell-ring';
	import type { NoticeDetail, NoticeReadStatEntry } from '#lib/api-types.js';
	import {
		fetchNoticeDetail,
		fetchNoticeReadStats,
		getNoticeErrorMessage,
		remindNotice
	} from './notice-api.js';
	import { sanitizeNoticeHtml } from './sanitize.js';
	import { NOTICE_READ_STATS_PAGE_SIZE } from './read-stats-paging.js';
	import EmptyContent from '#lib/components/common/empty-content.svelte';
	import * as Avatar from '#lib/components/ui/avatar/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as ScrollArea from '#lib/components/ui/scroll-area/index.js';
	import * as Sheet from '#lib/components/ui/sheet/index.js';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import * as Tabs from '#lib/components/ui/tabs/index.js';
	import { dictItemsQueryKey, fetchDictItems } from '#lib/features/dicts/dict-api.js';
	import { getDictItemLabel } from '#lib/stores/dict-store.svelte.js';
	import { useMenuPermissions } from '#lib/hooks/use-permissions.svelte.js';
	import { t } from '#lib/i18n/index.js';
	import { formatDateTime } from '#lib/format-date.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';

	/**
	 * 公告详情抽屉（管理侧，对齐 React 端 NoticeDetailDrawer，契约 v1.7.0）：
	 * 公告信息 + 富文本内容（DOMPurify 消毒渲染）+ 已读率 + 已读/未读 Tab
	 * （分页名单，加载更多）+ 一键催办（24h 防频由后端 409 拦截）。
	 *
	 * 详情数据由抽屉内部按 id 拉取（列表行 Notice 不含 content/scopes）；
	 * 已读/未读名单按 Tab 独立加载并保留在本实例内（催办后重置刷新）。
	 */
	type ReadTab = 'read' | 'unread';

	interface StatsBucket {
		entries: NoticeReadStatEntry[];
		page: number;
		total: number;
		loadedOnce: boolean;
		loading: boolean;
		loadingMore: boolean;
	}

	function createBucket(): StatsBucket {
		return {
			entries: [],
			page: 0,
			total: 0,
			loadedOnce: false,
			loading: false,
			loadingMore: false
		};
	}

	function createBuckets(): Record<ReadTab, StatsBucket> {
		return { read: createBucket(), unread: createBucket() };
	}

	let {
		open = $bindable(false),
		notice
	}: {
		open?: boolean;
		notice: NoticeDetail | null;
	} = $props();

	const permissions = useMenuPermissions();

	const detailOptions = toStore(() => ({
		queryKey: ['notices', 'detail', notice?.id ?? ''],
		queryFn: () => fetchNoticeDetail(notice?.id ?? ''),
		enabled: Boolean(notice) && open,
		staleTime: 0
	}));
	const detailQuery = createQuery(detailOptions);
	const detailState = fromStore(detailQuery);
	const detail = $derived<NoticeDetail | null>(detailState.current.data ?? notice);

	const sanitizedContent = $derived(sanitizeNoticeHtml(detail?.content ?? ''));

	const statusDictQuery = createQuery({
		queryKey: dictItemsQueryKey('notice_status'),
		queryFn: () => fetchDictItems('notice_status')
	});
	const statusDictState = fromStore(statusDictQuery);
	const statusDict = $derived(statusDictState.current.data ?? []);

	function statusLabel(value: string) {
		const item = statusDict.find((entry) => entry.value === value);

		return item ? getDictItemLabel(item, t) : value;
	}

	const readRatePercent = $derived.by(() => {
		const rate = detail?.readRate;

		return rate === null || rate === undefined ? null : Math.round(rate);
	});

	let readTab = $state<string>('unread');
	const currentTab = $derived<ReadTab>(readTab === 'read' ? 'read' : 'unread');
	let stats = $state<Record<ReadTab, StatsBucket>>(createBuckets());
	let reminding = $state(false);

	const activeBucket = $derived(stats[currentTab]);
	const entries = $derived(activeBucket.entries);
	const hasMoreStats = $derived(
		activeBucket.page * NOTICE_READ_STATS_PAGE_SIZE < activeBucket.total
	);

	// 公告切换或重新打开时重置名单缓存；generation 用于丢弃在途旧请求
	let lastNoticeId: string | null = null;
	let lastOpen = false;
	let statsGeneration = 0;

	$effect(() => {
		const id = notice?.id ?? null;
		const isOpen = open;

		if (id !== lastNoticeId || (isOpen && !lastOpen)) {
			lastNoticeId = id;
			statsGeneration += 1;
			stats = createBuckets();
			if (isOpen) readTab = 'unread';
		}

		lastOpen = isOpen;
	});

	async function loadStats(tab: ReadTab, page: number) {
		const noticeId = notice?.id;

		if (!noticeId) return;
		const bucket = stats[tab];

		if (page === 1) {
			if (bucket.loading) return;
			stats = { ...stats, [tab]: { ...bucket, loading: true } };
		} else {
			if (bucket.loadingMore) return;
			stats = { ...stats, [tab]: { ...bucket, loadingMore: true } };
		}

		const generation = statsGeneration;

		try {
			const result = await fetchNoticeReadStats(noticeId, tab, page, NOTICE_READ_STATS_PAGE_SIZE);
			if (generation !== statsGeneration || notice?.id !== noticeId) return;
			const prev = stats[tab];

			stats = {
				...stats,
				[tab]: {
					...prev,
					entries: page === 1 ? result.data : [...prev.entries, ...result.data],
					page: result.pagination.page,
					total: result.pagination.total,
					loadedOnce: true,
					loading: false,
					loadingMore: false
				}
			};
		} catch {
			if (generation !== statsGeneration || notice?.id !== noticeId) return;
			const prev = stats[tab];

			stats = {
				...stats,
				[tab]: { ...prev, loadedOnce: true, loading: false, loadingMore: false }
			};
		}
	}

	// 打开且当前 Tab 尚未加载时拉取首页
	$effect(() => {
		if (!open || !notice) return;

		const bucket = stats[currentTab];

		if (!bucket.loadedOnce && !bucket.loading) {
			void loadStats(currentTab, 1);
		}
	});

	function loadMore() {
		if (activeBucket.loadingMore || !hasMoreStats) return;
		void loadStats(currentTab, activeBucket.page + 1);
	}

	function handleRemind() {
		const noticeId = notice?.id;

		if (!noticeId || reminding) return;
		reminding = true;
		const promise = remindNotice(noticeId).then((result) => {
			// 催办后未读名单与统计刷新（提示反馈统一由 toast.promise 呈现）
			statsGeneration += 1;
			stats = createBuckets();
			if (readTab !== 'unread') readTab = 'unread';

			return result;
		});

		toast.promise(promise, {
			loading: t('features.notices.detail.reminding'),
			success: (result: { remindedCount: number }) =>
				t('features.notices.detail.remindSuccess', { count: result.remindedCount }),
			error: (error: unknown) => getNoticeErrorMessage(error)
		});
		void promise.then(
			() => {
				reminding = false;
			},
			() => {
				reminding = false;
			}
		);
	}

	const canRemind = $derived(
		currentTab === 'unread' &&
			Boolean(detail) &&
			detail?.status === 'published' &&
			entries.length > 0 &&
			!reminding
	);
</script>

<Sheet.Root bind:open>
	<Sheet.Content side="right" class="w-140 max-w-full sm:max-w-none" closeLabel={t('common.close')}>
		<Sheet.Header>
			<Sheet.Title class="truncate">
				{detail?.title ?? t('features.notices.detail.titleFallback')}
			</Sheet.Title>
		</Sheet.Header>
		<ScrollArea.Root class="min-h-0 flex-1">
			<div class="flex flex-col gap-4 px-4 pb-2">
				{#if detail}
					<!-- 公告信息 -->
					<div class="flex flex-wrap items-center gap-2">
						{#if detail.isTop}
							<Badge variant="secondary">{t('features.notices.status.top')}</Badge>
						{/if}
						<Badge
							variant={detail.status === 'published'
								? 'secondary'
								: detail.status === 'withdrawn'
									? 'destructive'
									: 'outline'}
						>
							{statusLabel(detail.status)}
						</Badge>
						<span class="text-xs text-muted-foreground">
							{t('features.notices.detail.publisher', {
								name: detail.publisherName ?? '—',
								time: formatDateTime(detail.publishTime, languageStore.language)
							})}
						</span>
					</div>

					<!-- 已读率 -->
					<div class="flex flex-col gap-1 rounded-lg border border-border px-3 py-2">
						<div class="flex items-center justify-between">
							<span class="text-xs text-muted-foreground">
								{t('features.notices.detail.readRate')}
							</span>
							<span class="text-xs">
								{readRatePercent === null
									? '—'
									: `${readRatePercent}%（${detail.readCount}/${detail.totalCount}）`}
							</span>
						</div>
						{#if readRatePercent !== null}
							<div
								role="progressbar"
								aria-label={t('features.notices.detail.readRate')}
								aria-valuenow={readRatePercent}
								aria-valuemin={0}
								aria-valuemax={100}
								class="h-2 w-full overflow-hidden rounded-full bg-muted"
							>
								<div
									class="h-full bg-primary transition-all"
									style="width: {readRatePercent}%"
								></div>
							</div>
						{/if}
					</div>

					<!-- 富文本内容（DOMPurify 消毒渲染，阻断存储型 XSS） -->
					{#if detailState.current.isLoading}
						<div
							aria-hidden="true"
							class="flex flex-col gap-2 rounded-lg border border-border px-4 py-3"
						>
							<Skeleton class="h-4 w-3/4 rounded-md" />
							<Skeleton class="h-4 w-full rounded-md" />
							<Skeleton class="h-4 w-5/6 rounded-md" />
							<Skeleton class="h-4 w-2/3 rounded-md" />
						</div>
					{:else}
						<ScrollArea.Root
							class="rounded-lg border border-border [&_[data-slot=scroll-area-viewport]]:max-h-96"
						>
							<div class="notice-prose px-4 py-3 text-sm">
								<!-- eslint-disable-next-line svelte/no-at-html-tags -- 内容来自 Tiptap 编辑并经 DOMPurify 消毒（sanitizeNoticeHtml） -->
								{@html sanitizedContent}
							</div>
						</ScrollArea.Root>
					{/if}

					<!-- 已读/未读 Tab（催办按钮见 Footer） -->
					<Tabs.Root bind:value={readTab}>
						<Tabs.List aria-label={t('features.notices.detail.readTabs')}>
							<Tabs.Trigger value="unread">{t('features.notices.detail.unreadTab')}</Tabs.Trigger>
							<Tabs.Trigger value="read">{t('features.notices.detail.readTab')}</Tabs.Trigger>
						</Tabs.List>
					</Tabs.Root>

					<div class="flex min-h-40 flex-col gap-1">
						{#if activeBucket.loading}
							<div aria-hidden="true" class="flex flex-col gap-2">
								{#each Array.from({ length: 4 }, (_, index) => index) as index (index)}
									<div class="flex items-center gap-3 rounded-lg px-2 py-1.5">
										<Skeleton class="size-8 rounded-full" />
										<div class="flex flex-1 flex-col gap-1">
											<Skeleton class="h-3 w-24 rounded-md" />
											<Skeleton class="h-2.5 w-32 rounded-md" />
										</div>
										<Skeleton class="h-2.5 w-20 rounded-md" />
									</div>
								{/each}
							</div>
						{:else if entries.length === 0}
							<EmptyContent class="py-8" title={t('features.notices.detail.emptyMembers')} />
						{:else}
							{#each entries as entry (entry.userId)}
								<div class="flex items-center gap-3 rounded-lg px-2 py-1.5">
									{#key entry.avatar ?? 'fallback'}
										<Avatar.Root size="sm" class="shrink-0">
											{#if entry.avatar}
												<Avatar.Image alt={entry.displayName} src={entry.avatar} />
											{/if}
											<Avatar.Fallback>{entry.displayName.slice(0, 1)}</Avatar.Fallback>
										</Avatar.Root>
									{/key}
									<div class="min-w-0 flex-1">
										<p class="truncate text-sm font-medium">{entry.displayName}</p>
										<p class="truncate text-xs text-muted-foreground">
											{entry.deptPath ?? entry.username}
										</p>
									</div>
									<span class="shrink-0 text-xs text-muted-foreground">
										{entry.readAt ? formatDateTime(entry.readAt, languageStore.language) : '—'}
									</span>
								</div>
							{/each}
						{/if}
					</div>

					{#if hasMoreStats}
						<Button
							variant="outline"
							class="w-full"
							disabled={activeBucket.loadingMore}
							onclick={loadMore}
						>
							{#if activeBucket.loadingMore}
								<Spinner data-icon="inline-start" />
							{/if}
							{t('features.notices.detail.loadMore')}
						</Button>
					{/if}
				{:else}
					<p class="text-sm text-muted-foreground">
						{t('features.notices.detail.titleFallback')}
					</p>
				{/if}
			</div>
		</ScrollArea.Root>

		<!-- Footer 恒显「关闭」（可编辑权限时与一键催办两列并排） -->
		<Sheet.Footer>
			<div
				class={permissions.canEdit
					? 'grid w-full grid-cols-2 gap-3'
					: 'grid w-full grid-cols-1 gap-3'}
			>
				<Button class="w-full" onclick={() => (open = false)}>{t('common.close')}</Button>
				{#if permissions.canEdit}
					<Button variant="outline" class="w-full" disabled={!canRemind} onclick={handleRemind}>
						{#if reminding}
							<Spinner data-icon="inline-start" />
							{t('features.notices.detail.reminding')}
						{:else}
							<BellRing data-icon="inline-start" />
							{t('features.notices.detail.remind')}
						{/if}
					</Button>
				{/if}
			</div>
		</Sheet.Footer>
	</Sheet.Content>
</Sheet.Root>
