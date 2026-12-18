<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { fromStore, toStore } from 'svelte/store';
	import { goto } from '$app/navigation';
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import type { NoticeDetail } from '#lib/api-types.js';
	import ErrorContent from '#lib/components/common/error-content.svelte';
	import * as Avatar from '#lib/components/ui/avatar/index.js';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Separator } from '#lib/components/ui/separator/index.js';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import { useMenus } from '#lib/hooks/use-menus.js';
	import { t } from '#lib/i18n/index.js';
	import { collectMenuPaths } from '#lib/menu-utils.js';
	import { formatDateTime } from '#lib/format-date.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';
	import { tabsStore } from '#lib/stores/tabs-store.svelte.js';
	import { fetchNoticeDetail } from './notice-api.js';
	import { sanitizeNoticeHtml } from './sanitize.js';

	/**
	 * 公告详情页（全员消费端，契约 v1.7.0 GET /notices/:id，对齐 React 端 NoticeDetailPage）：
	 * 服务端做可见性校验（super_admin / SEARCH 位 / 发布范围内 / 收到过该公告站内信）；
	 * 范围内用户进详情自动记首次已读（myReadAt）。
	 * 非菜单路由（从铃铛通知 / 我的公告入口跳转），登录即可达、不走菜单权限。
	 *
	 * 版式：Card 主容器承载返回入口 / 类型 Chip / 大标题 / 元信息 / Divider /
	 * 限高滚动正文卡片 / 底部已读状态。
	 */
	let { noticeId }: { noticeId: string } = $props();

	const menusQuery = fromStore(useMenus());
	const menuTree = $derived(menusQuery.current.data);

	// 公告管理菜单可达性：决定返回入口（返回列表 / 回到控制台）。
	// 无公告菜单权限的消费用户点「返回列表」会撞列表页门卫 403，须降级。
	const canAccessList = $derived(menuTree ? collectMenuPaths(menuTree).has('/org/notices') : false);

	const detailOptions = toStore(() => ({
		queryKey: ['notices', 'detail', noticeId],
		queryFn: () => fetchNoticeDetail(noticeId),
		staleTime: 0
	}));
	const detailQuery = createQuery(detailOptions);
	const detailState = fromStore(detailQuery);
	const notice = $derived<NoticeDetail | null>(detailState.current.data ?? null);
	const sanitizedContent = $derived(sanitizeNoticeHtml(notice?.content ?? ''));

	// 动态标签标题 + 面包屑父级（对齐 React NoticeDetailPage：公告标题原文不翻译）
	$effect(() => {
		const current = notice;

		if (!current) return;

		tabsStore.syncMeta({
			[`/org/notices/${noticeId}`]: {
				title: current.title,
				parentTitle: t('features.notices.detail.titleFallback')
			}
		});
	});

	function goBack() {
		void goto(canAccessList ? '/org/notices' : '/');
	}
</script>

<div class="mx-auto w-full max-w-3xl">
	{#if detailState.current.isLoading}
		<!-- 加载骨架：与最终卡片同形（信息栏 + 大标题 + 元信息 + 正文块） -->
		<Card.Root class="rounded-3xl shadow-sm">
			<Card.Header class="sr-only">
				<Card.Title>{t('features.notices.detail.titleFallback')}</Card.Title>
			</Card.Header>
			<Card.Content class="flex flex-col gap-5 p-6 md:p-8">
				<Skeleton class="h-6 w-28 rounded-full" />
				<Skeleton class="h-9 w-2/3 rounded-xl" />
				<Skeleton class="h-3.5 w-1/3 rounded-md" />
				<Skeleton class="h-64 w-full rounded-2xl" />
			</Card.Content>
		</Card.Root>
	{:else if detailState.current.isError || !notice}
		<div class="py-10">
			<ErrorContent
				title={t('features.notices.detail.notVisibleTitle')}
				description={t('features.notices.detail.notVisible')}
			>
				{#snippet action()}
					<Button size="sm" onclick={() => void goto('/')}>
						{t('features.notices.detail.backToConsole')}
					</Button>
				{/snippet}
			</ErrorContent>
		</div>
	{:else}
		<Card.Root class="rounded-3xl shadow-sm">
			<Card.Header class="sr-only">
				<Card.Title>{notice.title}</Card.Title>
			</Card.Header>
			<Card.Content class="flex flex-col gap-5 p-6 md:p-8">
				<!-- 返回入口：有公告菜单权限 → 返回列表；否则降级回控制台 -->
				<div>
					<Button size="sm" variant="ghost" onclick={goBack}>
						<ArrowLeft data-icon="inline-start" />
						{canAccessList
							? t('features.notices.detail.backToList')
							: t('features.notices.detail.backToConsole')}
					</Button>
				</div>

				<!-- 信息栏：类型标签 + 置顶标识 -->
				<div class="flex flex-wrap items-center gap-2">
					<Badge variant="secondary">{t('features.notices.detail.typeNotice')}</Badge>
					{#if notice.isTop}
						<Badge variant="outline">{t('features.notices.status.top')}</Badge>
					{/if}
				</div>

				<!-- 标题：大字号加粗，long heading -->
				<h1 class="text-2xl leading-relaxed font-bold">{notice.title}</h1>

				<!-- 元信息：发布人头像（有头像才显示）+ 发布人 · 发布时间 -->
				<div class="flex items-center gap-2">
					{#if notice.publisherAvatar}
						{#key notice.publisherAvatar}
							<Avatar.Root size="sm" class="shrink-0">
								<Avatar.Image alt={notice.publisherName ?? '—'} src={notice.publisherAvatar} />
								<Avatar.Fallback>{(notice.publisherName ?? '—').slice(0, 1)}</Avatar.Fallback>
							</Avatar.Root>
						{/key}
					{/if}
					<span class="text-xs text-muted-foreground">
						{t('features.notices.detail.publisher', {
							name: notice.publisherName ?? '—',
							time: formatDateTime(notice.publishTime, languageStore.language)
						})}
					</span>
				</div>

				<Separator />

				<!-- 正文：限高滚动容器防超长内容撑爆页面；content 缺失回退标题文本 -->
				<div class="max-h-120 overflow-y-auto rounded-2xl bg-muted/40 p-5">
					{#if notice.content}
						<div class="notice-prose text-sm leading-7">
							<!-- eslint-disable-next-line svelte/no-at-html-tags -- 内容来自 Tiptap 编辑并经 DOMPurify 消毒（sanitizeNoticeHtml） -->
							{@html sanitizedContent}
						</div>
					{:else}
						<p class="text-sm leading-7">{notice.title}</p>
					{/if}
				</div>

				<!-- 底部状态：已读时间弱化展示 -->
				<span class="text-xs text-muted-foreground">
					{notice.myReadAt
						? t('features.notices.detail.readAtTip', {
								time: formatDateTime(notice.myReadAt, languageStore.language)
							})
						: t('features.notices.detail.readRecorded')}
				</span>
			</Card.Content>
		</Card.Root>
	{/if}
</div>
