<script lang="ts">
	import type { StatsLogItem } from '#lib/api-types.js';
	import Activity from '@lucide/svelte/icons/activity';
	import * as Avatar from '#lib/components/ui/avatar/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import EmptyContent from '#lib/components/common/empty-content.svelte';
	import { t } from '#lib/i18n/index.js';
	import { formatRelativeTime } from '#lib/format-date.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';

	/**
	 * 最近动态卡（对齐 React 端 RecentActivityCard）：
	 * 用户首字头像 + 操作人 + 动作人话文案 + 相对时间。数据为 type=operation 日志
	 * （服务端已剔除敏感字段；接口不返回头像，以姓名首字 Avatar fallback 呈现）。
	 */
	let {
		items,
		viewAll
	}: {
		items: StatsLogItem[];
		/** 卡头右侧出口（由页面按菜单可见性判定后传入；缺省不渲染） */
		viewAll?: { label: string; onclick: () => void } | null;
	} = $props();

	/**
	 * action → i18n 键映射（人话文案）。覆盖内置操作与登录/登出动作；
	 * 未收录的 action 回退显示原始值（等宽小字，保证不丢信息）。
	 */
	const ACTION_I18N: Record<string, string> = {
		'user.create': 'features.dashboard.action.userCreate',
		'user.update': 'features.dashboard.action.userUpdate',
		'user.delete': 'features.dashboard.action.userDelete',
		'role.create': 'features.dashboard.action.roleCreate',
		'role.update': 'features.dashboard.action.roleUpdate',
		'menu.update': 'features.dashboard.action.menuUpdate',
		'dept.create': 'features.dashboard.action.deptCreate',
		'dept.update': 'features.dashboard.action.deptUpdate',
		'dept.sort': 'features.dashboard.action.deptSort',
		'post.create': 'features.dashboard.action.postCreate',
		'post.update': 'features.dashboard.action.postUpdate',
		'notice.create': 'features.dashboard.action.noticeCreate',
		'notice.update': 'features.dashboard.action.noticeUpdate',
		'notice.withdraw': 'features.dashboard.action.noticeWithdraw',
		'notice.remind': 'features.dashboard.action.noticeRemind',
		'log.delete': 'features.dashboard.action.logDelete',
		'login.success': 'features.dashboard.action.loginSuccess',
		'login.success.demo': 'features.dashboard.action.loginDemo',
		logout: 'features.dashboard.action.logout'
	};
</script>

<Card.Root class="dashboard-card h-full">
	<Card.Header class="flex flex-row items-center justify-between gap-2">
		<Card.Title class="flex items-center gap-2 text-base">
			<Activity aria-hidden="true" class="size-4 text-primary" />
			{t('features.dashboard.activity.title')}
		</Card.Title>
		{#if viewAll}
			<Button size="sm" variant="ghost" onclick={viewAll.onclick}>{viewAll.label}</Button>
		{/if}
	</Card.Header>
	<Card.Content class="flex flex-col gap-1">
		{#if items.length === 0}
			<EmptyContent title={t('features.dashboard.activity.empty')} />
		{:else}
			{#each items as item (item.id)}
				{@const name = item.displayName ?? item.username ?? t('features.dashboard.activity.system')}
				{@const actionKey = ACTION_I18N[item.action]}
				<div
					class="flex items-center gap-3 rounded-lg px-2 py-2 transition-colors hover:bg-muted/60"
				>
					{#key item.avatar ?? 'fallback'}
						<Avatar.Root size="sm" class="shrink-0">
							{#if item.avatar}
								<Avatar.Image alt={name} src={item.avatar} />
							{/if}
							<Avatar.Fallback>{name.slice(0, 1)}</Avatar.Fallback>
						</Avatar.Root>
					{/key}
					<div class="min-w-0 flex-1 truncate text-sm">
						<span class="font-medium text-foreground">{name}</span>
						{#if actionKey}
							<span class="ms-1.5 text-muted-foreground">{t(actionKey)}</span>
						{:else}
							<span class="ms-1.5 font-mono text-xs text-muted-foreground">{item.action}</span>
						{/if}
					</div>
					<time
						class="shrink-0 text-xs text-muted-foreground tabular-nums"
						datetime={item.createdAt}
					>
						{formatRelativeTime(item.createdAt, languageStore.language)}
					</time>
				</div>
			{/each}
		{/if}
	</Card.Content>
</Card.Root>
