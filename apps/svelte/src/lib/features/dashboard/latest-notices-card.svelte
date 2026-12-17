<script lang="ts">
	import type { StatsNoticeItem } from '#lib/api-types.js';
	import Megaphone from '@lucide/svelte/icons/megaphone';
	import * as Avatar from '#lib/components/ui/avatar/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import EmptyContent from '#lib/components/common/empty-content.svelte';
	import { t } from '#lib/i18n/index.js';
	import { formatDateTime } from '#lib/format-date.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';

	/**
	 * 最新公告卡（plan §4.2 副图 2，对齐 React 端 LatestNoticesCard）：
	 * 已发布公告标题 + 发布人 + 发布时间（服务端仅返回标题/时间/发布人显示名，
	 * 不含正文与范围等敏感信息；每条两行布局与最近动态 5 条高度基本一致）。
	 */
	let {
		items,
		viewAll
	}: {
		items: StatsNoticeItem[];
		/** 卡头右侧出口（由页面按菜单可见性判定后传入；缺省不渲染） */
		viewAll?: { label: string; onclick: () => void } | null;
	} = $props();
</script>

<Card.Root class="dashboard-card h-full">
	<Card.Header class="flex flex-row items-center justify-between gap-2">
		<Card.Title class="flex items-center gap-2 text-base">
			<Megaphone aria-hidden="true" class="size-4 text-primary" />
			{t('features.dashboard.notices.title')}
		</Card.Title>
		{#if viewAll}
			<Button size="sm" variant="ghost" onclick={viewAll.onclick}>{viewAll.label}</Button>
		{/if}
	</Card.Header>
	<Card.Content class="flex flex-col gap-1">
		{#if items.length === 0}
			<EmptyContent title={t('features.dashboard.notices.empty')} />
		{:else}
			{#each items as item (item.id)}
				<div
					class="flex items-start gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-muted/60"
				>
					<Megaphone aria-hidden="true" class="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
					<div class="min-w-0 flex-1">
						<p class="truncate text-sm text-foreground">{item.title}</p>
						<div class="flex items-center gap-1.5">
							{#key item.publisherAvatar ?? 'fallback'}
								<Avatar.Root class="size-4 shrink-0">
									{#if item.publisherAvatar}
										<Avatar.Image alt={item.publisherName ?? ''} src={item.publisherAvatar} />
									{/if}
									<Avatar.Fallback>{(item.publisherName ?? '?').slice(0, 1)}</Avatar.Fallback>
								</Avatar.Root>
							{/key}
							<span class="text-xs text-muted-foreground">
								{t('features.dashboard.notices.publisher')}{item.publisherName ??
									t('features.dashboard.notices.unknownPublisher')}
							</span>
						</div>
					</div>
					<time
						class="shrink-0 text-xs text-muted-foreground tabular-nums"
						datetime={item.publishTime}
					>
						{formatDateTime(item.publishTime, languageStore.language)}
					</time>
				</div>
			{/each}
		{/if}
	</Card.Content>
</Card.Root>
