<script lang="ts">
	import { createQuery } from '@tanstack/svelte-query';
	import { fromStore } from 'svelte/store';
	import { goto } from '$app/navigation';
	import Building2 from '@lucide/svelte/icons/building-2';
	import History from '@lucide/svelte/icons/history';
	import LogIn from '@lucide/svelte/icons/log-in';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Users from '@lucide/svelte/icons/users';
	import type { StatsOverview } from '#lib/api-types.js';
	import EmptyContent from '#lib/components/common/empty-content.svelte';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Skeleton } from '#lib/components/ui/skeleton/index.js';
	import * as Tabs from '#lib/components/ui/tabs/index.js';
	import { useMenus } from '#lib/hooks/use-menus.js';
	import { t } from '#lib/i18n/index.js';
	import { collectMenuPaths } from '#lib/menu-utils.js';
	import { authStore } from '#lib/stores/auth-store.svelte.js';
	import KpiCard from './kpi-card.svelte';
	import LatestNoticesCard from './latest-notices-card.svelte';
	import RecentActivityCard from './recent-activity-card.svelte';
	import { STATS_OVERVIEW_QUERY_KEY, fetchStatsOverview } from './stats-api.js';
	import WelcomeBanner from './welcome-banner.svelte';

	/**
	 * Dashboard 概览页（契约 v1.12.0，对齐 React 端 DashboardPage，plan-dashboard-playground.md §4）。
	 *
	 * 布局骨架（§4.1）：欢迎横幅（时段问候 + 日期/天气 + 快捷入口）→
	 * KPI 行（4 张扁平卡：图标徽标 + 标题 + 状态 badge + 大数字 + 底部 sparkline）→
	 * 主图表卡（登录趋势：卡头右侧时间范围 Tabs + 卡内周期/日均小结带）+
	 * 角色占比卡（等高自适应，圆心显示成员总数）→ 最近动态 + 最新公告（各 1/2）。
	 *
	 * - 数据：单一聚合接口 GET /stats/overview，整页只有一个查询 key；
	 *   趋势区间 7/30 日是图表视图状态，对固定 30 点的 loginTrend 本地截取，切 Tabs 不发请求；
	 * - 图表：@unovis 经动态 import 分包（不进首屏 chunk），Skeleton 等高占位杜绝跳变；
	 * - 动画：区块入场 stagger（CSS，尊重 prefers-reduced-motion）+ NumberFlow 数字滚动；
	 * - 宽屏：内容限宽 max-w-7xl 居中。
	 */

	const ACTIVITY_PATH = '/settings/logs';
	const NOTICES_PATH = '/org/notices';

	/** 环比昨日百分比（昨日为 0 时不计环比返回 null） */
	function loginDeltaPercent(kpis: StatsOverview['kpis']): number | null {
		if (kpis.loginsYesterday === 0) return null;

		return (
			Math.round(((kpis.loginsToday - kpis.loginsYesterday) / kpis.loginsYesterday) * 1000) / 10
		);
	}

	const statsQuery = createQuery({
		queryKey: STATS_OVERVIEW_QUERY_KEY,
		queryFn: fetchStatsOverview,
		staleTime: 60_000
	});
	const statsState = fromStore(statsQuery);
	const data = $derived<StatsOverview | null>(statsState.current.data ?? null);
	const user = $derived(authStore.user);

	const menusQuery = useMenus();
	const menuTree = $derived($menusQuery.data ?? []);
	const visiblePaths = $derived(collectMenuPaths(menuTree));

	const activityViewAll = $derived(
		visiblePaths.has(ACTIVITY_PATH)
			? {
					label: t('features.dashboard.activity.viewAll'),
					onclick: () => void goto(ACTIVITY_PATH)
				}
			: null
	);
	const noticesViewAll = $derived(
		visiblePaths.has(NOTICES_PATH)
			? {
					label: t('features.dashboard.notices.viewAll'),
					onclick: () => void goto(NOTICES_PATH)
				}
			: null
	);

	// 图表重依赖（@unovis）动态分包
	const loginTrendImport = import('./login-trend-chart.svelte');
	const roleDistributionImport = import('./role-distribution-chart.svelte');

	let range = $state('7');
	const days = $derived(range === '30' ? 30 : 7);

	const kpis = $derived(data?.kpis);
	const delta = $derived(kpis ? loginDeltaPercent(kpis) : null);
	const trendSeries = $derived(data ? data.loginTrend.slice(-days) : []);
	const periodTotal = $derived(trendSeries.reduce((sum, point) => sum + point.count, 0));
	const dailyAvg = $derived(trendSeries.length ? Math.round(periodTotal / trendSeries.length) : 0);
</script>

{#if statsState.current.isError}
	<div class="flex min-h-[50vh] items-center justify-center" data-dashboard-stagger="1">
		<EmptyContent
			title={t('features.dashboard.error.title')}
			description={statsState.current.error?.message ?? ''}
		>
			{#snippet action()}
				<Button size="sm" variant="outline" onclick={() => void statsState.current.refetch()}>
					<RotateCcw aria-hidden="true" data-icon="inline-start" />
					{t('common.retry')}
				</Button>
			{/snippet}
		</EmptyContent>
	</div>
{:else if !user || !data || !kpis}
	<!-- 整页骨架：布局与真实内容一致（§4.1 视觉语言 5，杜绝跳变） -->
	<div
		aria-busy="true"
		aria-label={t('common.loading')}
		class="mx-auto flex w-full max-w-7xl flex-col gap-6"
	>
		<Skeleton class="h-32 rounded-3xl" />
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
			{#each [0, 1, 2, 3] as index (index)}
				<Skeleton class="h-36 rounded-3xl" />
			{/each}
		</div>
		<div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
			<Skeleton class="h-96 rounded-3xl lg:col-span-2" />
			<Skeleton class="h-96 rounded-3xl" />
		</div>
		<div class="grid grid-cols-1 gap-4 md:grid-cols-2">
			<Skeleton class="h-80 rounded-3xl" />
			<Skeleton class="h-80 rounded-3xl" />
		</div>
	</div>
{:else}
	<div class="mx-auto flex w-full max-w-7xl flex-col gap-6">
		<!-- 页头：欢迎横幅（问候 + 日期/天气 + 快捷入口） -->
		<div data-dashboard-stagger="1">
			<WelcomeBanner {user} />
		</div>

		<!-- KPI 行（4 张卡：图标徽标 + 标题 + 右上 badge + 大数字 + 底部趋势带） -->
		<div class="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4" data-dashboard-stagger="2">
			<KpiCard
				badge={t('features.dashboard.kpi.usersToday', { count: kpis.usersTodayNew })}
				badgeTone={kpis.usersTodayNew === 0 ? 'neutral' : 'accent'}
				icon={Users}
				label={t('features.dashboard.kpi.users')}
				series={kpis.usersDailyNew}
				value={kpis.usersTotal}
			/>
			<KpiCard
				badge={delta === null
					? undefined
					: delta === 0
						? t('features.dashboard.kpi.deltaFlat')
						: `${delta > 0 ? '↑' : '↓'} ${Math.abs(delta)}%`}
				badgeTone={delta === null || delta === 0 ? 'neutral' : delta > 0 ? 'up' : 'down'}
				icon={LogIn}
				label={t('features.dashboard.kpi.logins')}
				series={kpis.loginsDailyNew}
				value={kpis.loginsToday}
			/>
			<KpiCard
				badge={t('features.dashboard.kpi.logsToday', { count: kpis.logsToday })}
				icon={History}
				label={t('features.dashboard.kpi.logs')}
				series={kpis.logsDailyNew}
				value={kpis.logsTotal}
			/>
			<KpiCard
				badge={t('features.dashboard.kpi.orgPosts', { count: kpis.postsCount })}
				icon={Building2}
				label={t('features.dashboard.kpi.org')}
				value={kpis.deptsCount}
			/>
		</div>

		<!-- 主图表卡（2/3，卡头右侧时间范围切换）+ 角色占比卡（1/3，等高自适应） -->
		<div class="grid grid-cols-1 gap-4 lg:grid-cols-3" data-dashboard-stagger="3">
			<Card.Root class="dashboard-card flex flex-col lg:col-span-2">
				<Card.Header class="flex flex-row flex-nowrap items-center justify-between gap-3">
					<Card.Title class="min-w-0 truncate text-base">
						{t('features.dashboard.chart.loginTrend')}
					</Card.Title>
					<Tabs.Root bind:value={range} class="shrink-0 gap-0">
						<Tabs.List aria-label={t('features.dashboard.range.label')}>
							<Tabs.Trigger value="7" class="whitespace-nowrap">
								{t('features.dashboard.range.days7')}
							</Tabs.Trigger>
							<Tabs.Trigger value="30" class="whitespace-nowrap">
								{t('features.dashboard.range.days30')}
							</Tabs.Trigger>
						</Tabs.List>
					</Tabs.Root>
				</Card.Header>
				<Card.Content class="flex min-h-0 flex-1 flex-col gap-3">
					<!-- 小结带：浅底成组，与下方图表拉开层次（值随所选区间变化） -->
					<div class="flex items-center gap-6 rounded-2xl bg-muted/60 px-4 py-2.5">
						<div class="flex flex-col gap-0.5">
							<span class="text-xs text-muted-foreground">
								{t('features.dashboard.chart.periodLogins')}
							</span>
							<span class="text-lg leading-6 font-semibold text-foreground tabular-nums">
								{periodTotal}
							</span>
						</div>
						<span aria-hidden="true" class="h-8 w-px bg-border"></span>
						<div class="flex flex-col gap-0.5">
							<span class="text-xs text-muted-foreground">
								{t('features.dashboard.chart.dailyAvgLogins')}
							</span>
							<span class="text-lg leading-6 font-semibold text-foreground tabular-nums">
								{dailyAvg}
							</span>
						</div>
					</div>
					<div class="flex min-h-0 flex-1">
						{#await loginTrendImport}
							<Skeleton class="dashboard-trend-glow min-h-56 w-full flex-1 rounded-3xl" />
						{:then { default: LoginTrendChart }}
							<LoginTrendChart series={trendSeries} />
						{/await}
					</div>
				</Card.Content>
			</Card.Root>
			<Card.Root class="dashboard-card flex flex-col">
				<Card.Header>
					<Card.Title class="text-base">{t('features.dashboard.chart.roles')}</Card.Title>
				</Card.Header>
				<Card.Content class="flex min-h-0 flex-1 flex-col">
					{#await roleDistributionImport}
						<Skeleton class="min-h-56 w-full flex-1 rounded-3xl" />
					{:then { default: RoleDistributionChart }}
						<RoleDistributionChart slices={data.roleDistribution} />
					{/await}
				</Card.Content>
			</Card.Root>
		</div>

		<!-- 最近动态 + 最新公告（各 1/2） -->
		<div class="grid grid-cols-1 gap-4 md:grid-cols-2" data-dashboard-stagger="4">
			<RecentActivityCard items={data.recentLogs.slice(0, 7)} viewAll={activityViewAll} />
			<LatestNoticesCard items={data.latestNotices} viewAll={noticesViewAll} />
		</div>
	</div>
{/if}
