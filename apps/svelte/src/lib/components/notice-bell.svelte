<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { fromStore, toStore } from 'svelte/store';
	import { goto } from '$app/navigation';
	import AlarmClock from '@lucide/svelte/icons/alarm-clock';
	import Bell from '@lucide/svelte/icons/bell';
	import BellRing from '@lucide/svelte/icons/bell-ring';
	import Settings from '@lucide/svelte/icons/settings';
	import type { AppNotification } from '#lib/api-types.js';
	import {
		fetchNotifications,
		fetchUnreadCount,
		readAllNotifications,
		readNotification
	} from '#lib/features/notice/notification-api.js';
	import EmptyContent from '#lib/components/common/empty-content.svelte';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as ScrollArea from '#lib/components/ui/scroll-area/index.js';
	import * as Sheet from '#lib/components/ui/sheet/index.js';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import { Spinner } from '#lib/components/ui/spinner/index.js';
	import * as Tabs from '#lib/components/ui/tabs/index.js';
	import { t } from '#lib/i18n/index.js';
	import { formatRelativeTime } from '#lib/format-date.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';
	import { queryClient } from '#lib/query-client.js';
	import { cn } from '#lib/utils.js';

	/**
	 * 顶栏通知铃铛（契约 v1.7.0 站内信，对齐 React 端 NoticeBell）：
	 * - 未读数 60s 轮询（红点 Badge，>99 显示 99+）；
	 * - Sheet 抽屉面板展示通知列表（未读/全部 两个筛选页签，最新在前）；
	 * - 点击条目：先标记已读（跳转即可读，失败静默），有 link 则关抽屉并跳转；
	 * - Footer：「全部已读」一键清零 + 「查看我的公告」入口。
	 */
	/** 通知类型 → 图标（装饰性，aria-hidden） */
	const NOTIFICATION_ICONS = {
		notice_publish: BellRing,
		notice_remind: AlarmClock,
		system: Settings
	} as const;

	let open = $state(false);
	let activeTab = $state<string>('unread');
	let readAllPending = $state(false);
	let isOpeningMyNotices = $state(false);

	const unreadOptions = toStore(() => ({
		queryKey: ['notifications', 'unread-count'],
		queryFn: fetchUnreadCount,
		refetchInterval: 60_000,
		staleTime: 30_000
	}));
	const unreadQuery = createQuery(unreadOptions);
	const unreadState = fromStore(unreadQuery);
	const unreadCount = $derived(unreadState.current.data?.count ?? 0);

	const listOptions = toStore(() => ({
		queryKey: ['notifications', 'list', activeTab],
		queryFn: () =>
			fetchNotifications({
				page: 1,
				pageSize: 20,
				unreadOnly: activeTab === 'unread'
			}),
		enabled: open,
		staleTime: 0
	}));
	const listQuery = createQuery(listOptions);
	const listState = fromStore(listQuery);
	const notifications = $derived<AppNotification[]>(listState.current.data?.data ?? []);
	const totalNotifications = $derived(listState.current.data?.pagination.total ?? 0);

	const emptyTitle = $derived(
		activeTab === 'unread'
			? t('layout.header.noUnreadNotifications')
			: t('layout.header.noNotifications')
	);

	function invalidateNotifications() {
		void queryClient.invalidateQueries({ queryKey: ['notifications'] });
	}

	function openBell() {
		activeTab = 'unread';
		open = true;
	}

	function readOne(id: string) {
		// 标记已读后刷新未读数/列表（失败静默：不打断跳转）
		void readNotification(id)
			.then(() => invalidateNotifications())
			.catch(() => {});
	}

	async function readAll() {
		if (readAllPending) return;
		readAllPending = true;

		try {
			await readAllNotifications();
			invalidateNotifications();
		} catch {
			// 失败静默：铃铛为辅助入口，不弹错打断当前操作
		} finally {
			readAllPending = false;
		}
	}

	function handleItemClick(notification: AppNotification) {
		if (!notification.link) {
			readOne(notification.id);

			return;
		}
		// 标记已读后跳转（跳转即可读，失败静默）
		readOne(notification.id);
		open = false;
		void goto(notification.link);
	}

	async function openMyNotices() {
		if (isOpeningMyNotices) return;
		isOpeningMyNotices = true;
		open = false;

		try {
			await goto('/my-notices');
		} finally {
			isOpeningMyNotices = false;
		}
	}
</script>

<div class="relative">
	<Button
		variant="ghost"
		size="icon-sm"
		aria-label={unreadCount > 0
			? `${t('layout.header.notifications')} (${unreadCount})`
			: t('layout.header.notifications')}
		onclick={openBell}
	>
		<Bell />
	</Button>
	{#if unreadCount > 0}
		<Badge
			variant="destructive"
			class="pointer-events-none absolute -top-1 -right-1 h-4 min-w-4 justify-center rounded-full px-1 text-[10px]"
		>
			{unreadCount > 99 ? '99+' : unreadCount}
		</Badge>
	{/if}
</div>

<Sheet.Root bind:open>
	<Sheet.Content side="right" class="w-100 max-w-full sm:max-w-none" closeLabel={t('common.close')}>
		<Sheet.Header class="flex-col gap-3 pb-3">
			<Sheet.Title class="min-w-0 truncate font-bold">
				{t('layout.header.notifications')}
			</Sheet.Title>
			<Tabs.Root bind:value={activeTab}>
				<Tabs.List aria-label={t('layout.header.notifications')}>
					<Tabs.Trigger value="unread">{t('layout.header.unreadTab')}</Tabs.Trigger>
					<Tabs.Trigger value="all">{t('layout.header.allTab')}</Tabs.Trigger>
				</Tabs.List>
			</Tabs.Root>
		</Sheet.Header>

		<ScrollArea.Root class="min-h-0 flex-1">
			<div class="px-0">
				{#if listState.current.isPending}
					<!-- 逼真骨架屏：与通知条目同形（图标 + 标题/时间行 + 通栏摘要两行） -->
					<div aria-hidden="true" class="divide-y divide-border">
						{#each Array.from({ length: 5 }, (_, index) => index) as index (index)}
							<div class="px-4 py-3">
								<div class="flex w-full items-center gap-3">
									<Skeleton class="size-9 shrink-0 rounded-full" />
									<div class="flex min-w-0 flex-1 items-center justify-between gap-2">
										<Skeleton class="h-3.5 rounded-md" style="width: {60 - (index % 3) * 8}%" />
										<Skeleton class="h-2.5 w-12 shrink-0 rounded-md" />
									</div>
								</div>
								<div class="mt-2 flex flex-col gap-1.5">
									<Skeleton class="h-2.5 rounded-md" style="width: 92%" />
									<Skeleton class="h-2.5 rounded-md" style="width: {64 - (index % 3) * 10}%" />
								</div>
							</div>
						{/each}
					</div>
				{:else if notifications.length === 0}
					<div class="px-4 py-10">
						<EmptyContent title={emptyTitle} />
					</div>
				{:else}
					<div class="flex w-full flex-col divide-y divide-border">
						{#each notifications as notification (notification.id)}
							{@const isUnread = notification.readAt === null}
							{@const Icon = NOTIFICATION_ICONS[notification.type] ?? Bell}
							<Button
								type="button"
								variant="ghost"
								size="sm"
								class="mt-0 h-auto w-full flex-col items-start justify-start gap-1.5 rounded-none px-4 py-3 text-start font-normal whitespace-normal hover:bg-muted/60 focus-visible:bg-muted/60"
								onclick={() => handleItemClick(notification)}
							>
								<div class="flex w-full items-center gap-3">
									<div class="relative shrink-0">
										<div
											aria-hidden="true"
											class="flex size-9 items-center justify-center rounded-full bg-primary/10 text-primary"
										>
											<Icon class="size-4" />
										</div>
										<!-- 未读状态不能只靠视觉红点传达，SR 补播报 -->
										{#if isUnread}
											<span
												aria-hidden="true"
												class="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-destructive"
											></span>
											<span class="sr-only">{t('features.myNotices.filter.unread')}</span>
										{/if}
									</div>

									<div class="flex min-w-0 flex-1 items-center justify-between gap-2">
										<span class={cn('min-w-0 truncate text-sm', isUnread && 'font-medium')}>
											{notification.title}
										</span>
										<span class="shrink-0 text-xs text-muted-foreground">
											{formatRelativeTime(notification.createdAt, languageStore.language)}
										</span>
									</div>
								</div>
								{#if notification.content}
									<p class="line-clamp-2 text-xs text-muted-foreground">
										{notification.content}
									</p>
								{/if}
							</Button>
						{/each}
					</div>
				{/if}
				{#if totalNotifications > notifications.length}
					<p class="pt-2 pb-1 text-center text-xs text-muted-foreground">
						{t('layout.header.moreNotifications')}
					</p>
				{/if}
			</div>
		</ScrollArea.Root>

		<Sheet.Footer class="grid w-full grid-cols-2 gap-2">
			<Button
				variant="outline"
				class="w-full"
				disabled={unreadCount === 0 || isOpeningMyNotices || readAllPending}
				onclick={readAll}
			>
				{#if readAllPending}
					<Spinner data-icon="inline-start" />
				{/if}
				{t('layout.header.readAll')}
			</Button>
			<Button
				class="w-full"
				disabled={readAllPending || isOpeningMyNotices}
				onclick={openMyNotices}
			>
				{#if isOpeningMyNotices}
					<Spinner data-icon="inline-start" />
				{/if}
				{t('layout.header.viewMyNotices')}
			</Button>
		</Sheet.Footer>
	</Sheet.Content>
</Sheet.Root>
