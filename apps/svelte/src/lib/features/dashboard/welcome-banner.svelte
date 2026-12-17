<script lang="ts">
	import { goto } from '$app/navigation';
	import type { AuthUser } from '#lib/api-types.js';
	import CalendarDays from '@lucide/svelte/icons/calendar-days';
	import Cloud from '@lucide/svelte/icons/cloud';
	import CloudRain from '@lucide/svelte/icons/cloud-rain';
	import CloudSnow from '@lucide/svelte/icons/cloud-snow';
	import CloudSun from '@lucide/svelte/icons/cloud-sun';
	import Megaphone from '@lucide/svelte/icons/megaphone';
	import ScrollText from '@lucide/svelte/icons/scroll-text';
	import Sun from '@lucide/svelte/icons/sun';
	import Users from '@lucide/svelte/icons/users';
	import Wind from '@lucide/svelte/icons/wind';
	import { Badge } from '#lib/components/ui/badge/index.js';
	import * as Card from '#lib/components/ui/card/index.js';
	import { Button } from '#lib/components/ui/button/index.js';
	import { useMenus } from '#lib/hooks/use-menus.js';
	import { t } from '#lib/i18n/index.js';
	import { collectMenuPaths } from '#lib/menu-utils.js';
	import { languageStore } from '#lib/stores/language-store.svelte.js';

	/**
	 * 欢迎横幅（对齐 React 端 WelcomeBanner）：
	 *
	 * - 左侧：时段问候 + 情绪副标题 + 信息 Badge 行（当日日期为真实本地时间；
	 *   天气为按日期确定性生成的虚拟演示数据，刷新/重渲不跳变）；
	 * - 右侧：快捷入口按钮（导航语义），按用户可见菜单过滤后渲染，
	 *   与路由守卫同一判据（collectMenuPaths），避免展示越权入口；
	 * - 视觉：主色径向光晕 + 同心圆环装饰（app.css .dashboard-welcome，token 取色）。
	 */

	/** 暖季 / 寒季天气现象池（寒季仅 12 / 1 / 2 月，无降雨取雪替代） */
	const WARM_CONDITIONS = ['sunny', 'cloudy', 'overcast', 'rainy', 'windy'] as const;
	const COLD_CONDITIONS = ['cloudy', 'overcast', 'snowy', 'windy'] as const;
	type WeatherCondition = (typeof WARM_CONDITIONS)[number] | (typeof COLD_CONDITIONS)[number];

	/** 各月基准气温（虚构北温带四季曲线，单位 ℃） */
	const MONTH_BASE_TEMP = [2, 5, 10, 16, 22, 26, 30, 29, 24, 18, 10, 4];

	const CONDITION_ICONS = {
		cloudy: CloudSun,
		overcast: Cloud,
		rainy: CloudRain,
		snowy: CloudSnow,
		sunny: Sun,
		windy: Wind
	} as const;

	/** 按日期确定性生成当日「天气」（演示数据，同一天内恒定） */
	function weatherOfDay(date: Date): { condition: WeatherCondition; temp: number } {
		const month = date.getMonth();
		const pool = month === 11 || month <= 1 ? COLD_CONDITIONS : WARM_CONDITIONS;
		const seed = date.getFullYear() * 372 + (month + 1) * 31 + date.getDate();
		const condition = pool[seed % pool.length];
		const temp = MONTH_BASE_TEMP[month] + (seed % 5) - 2;

		return { condition, temp };
	}

	/** 按当前小时返回问候 i18n 键（5 点前凌晨 / 12 点前早安 / 18 点前午安 / 之后晚安） */
	function greetingKey(hour: number): string {
		if (hour < 5) return 'features.dashboard.greeting.dawn';
		if (hour < 12) return 'features.dashboard.greeting.morning';
		if (hour < 18) return 'features.dashboard.greeting.afternoon';

		return 'features.dashboard.greeting.evening';
	}

	/** 按时段返回副标题情绪文案 i18n 键（深夜/清晨/上午/午间/午后/晚间） */
	function subtitleKey(hour: number): string {
		if (hour < 5) return 'features.dashboard.subtitle.lateNight';
		if (hour < 9) return 'features.dashboard.subtitle.morning';
		if (hour < 12) return 'features.dashboard.subtitle.forenoon';
		if (hour < 14) return 'features.dashboard.subtitle.noon';
		if (hour < 18) return 'features.dashboard.subtitle.afternoon';

		return 'features.dashboard.subtitle.evening';
	}

	/** 快捷入口（导航至对应模块页；首个为主操作样式，其余 outline） */
	const QUICK_LINKS = [
		{ icon: Users, labelKey: 'menu.users', to: '/settings/users' },
		{ icon: Megaphone, labelKey: 'menu.notices', to: '/org/notices' },
		{ icon: ScrollText, labelKey: 'menu.logs', to: '/settings/logs' }
	] as const;

	let { user }: { user: AuthUser } = $props();

	const menusQuery = useMenus();
	const menuTree = $derived($menusQuery.data ?? []);

	const now = new Date();

	// 与路由守卫同判据：目标路径在用户可见菜单集合内才渲染入口
	const links = $derived.by(() => {
		const visiblePaths = collectMenuPaths(menuTree);

		return QUICK_LINKS.filter((link) => visiblePaths.has(link.to));
	});

	const dateText = $derived.by(() => {
		const locale = languageStore.language;

		// 日期与星期分两段取词后按语言习惯连接：zh-CN「9月19日 星期六」、
		// en「Saturday, September 19」，避免默认拼合后的挤压观感
		const datePart = new Intl.DateTimeFormat(locale, {
			day: 'numeric',
			month: 'long'
		}).format(now);
		const weekdayPart = new Intl.DateTimeFormat(locale, { weekday: 'long' }).format(now);

		return locale.startsWith('en') ? `${weekdayPart}, ${datePart}` : `${datePart} ${weekdayPart}`;
	});

	const weather = $derived(weatherOfDay(now));
	const WeatherIcon = $derived(CONDITION_ICONS[weather.condition]);
</script>

<!-- 横幅卡为自定义视觉布局（问候语 + 信息 Badge + 快捷入口），无 Card.Header 结构，属记录在案的例外 -->
<Card.Root class="dashboard-welcome relative overflow-hidden">
	<Card.Content class="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
		<div class="flex min-w-0 flex-col gap-1">
			<h1 class="text-2xl font-semibold tracking-tight text-foreground">
				{t(greetingKey(now.getHours()), { name: user.displayName })}
			</h1>
			<p class="text-sm text-muted-foreground">{t(subtitleKey(now.getHours()))}</p>
			<div class="mt-2 flex flex-wrap items-center gap-2">
				<Badge variant="default">
					<CalendarDays aria-hidden="true" class="size-3" />
					{dateText}
				</Badge>
				<Badge variant="secondary" title={t('features.dashboard.banner.demoWeather')}>
					<WeatherIcon aria-hidden="true" class="size-3" />
					{t(`features.dashboard.banner.weather.${weather.condition}`)}
					{weather.temp}°C
				</Badge>
			</div>
		</div>
		{#if links.length > 0}
			<nav
				aria-label={t('features.dashboard.banner.quickLinks')}
				class="flex flex-wrap items-center gap-2 lg:justify-end"
			>
				{#each links as link, index (link.to)}
					<Button
						size="sm"
						variant={index === 0 ? 'default' : 'outline'}
						onclick={() => void goto(link.to)}
					>
						<link.icon aria-hidden="true" class="size-4" />
						{t(link.labelKey)}
					</Button>
				{/each}
			</nav>
		{/if}
	</Card.Content>
</Card.Root>
