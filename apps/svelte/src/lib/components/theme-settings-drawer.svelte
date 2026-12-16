<script lang="ts">
	import type { Component } from 'svelte';
	import { toast } from 'svelte-sonner';
	import Aperture from '@lucide/svelte/icons/aperture';
	import ArrowDownUp from '@lucide/svelte/icons/arrow-down-up';
	import ArrowLeftRight from '@lucide/svelte/icons/arrow-left-right';
	import ArrowRightLeft from '@lucide/svelte/icons/arrow-right-left';
	import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
	import Ban from '@lucide/svelte/icons/ban';
	import Check from '@lucide/svelte/icons/check';
	import ChevronsRight from '@lucide/svelte/icons/chevrons-right';
	import Circle from '@lucide/svelte/icons/circle';
	import Contrast from '@lucide/svelte/icons/contrast';
	import Eye from '@lucide/svelte/icons/eye';
	import Focus from '@lucide/svelte/icons/focus';
	import Gauge from '@lucide/svelte/icons/gauge';
	import Glasses from '@lucide/svelte/icons/glasses';
	import Monitor from '@lucide/svelte/icons/monitor';
	import Moon from '@lucide/svelte/icons/moon';
	import MoveHorizontal from '@lucide/svelte/icons/move-horizontal';
	import MoveUp from '@lucide/svelte/icons/move-up';
	import PaintBucket from '@lucide/svelte/icons/paint-bucket';
	import Rabbit from '@lucide/svelte/icons/rabbit';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Scan from '@lucide/svelte/icons/scan';
	import Shuffle from '@lucide/svelte/icons/shuffle';
	import Snail from '@lucide/svelte/icons/snail';
	import Square from '@lucide/svelte/icons/square';
	import SquareRoundCorner from '@lucide/svelte/icons/square-round-corner';
	import Squircle from '@lucide/svelte/icons/squircle';
	import Sun from '@lucide/svelte/icons/sun';
	import ZoomIn from '@lucide/svelte/icons/zoom-in';
	import { Button } from '#lib/components/ui/button/index.js';
	import * as Sheet from '#lib/components/ui/sheet/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import { t } from '#lib/i18n/index.js';
	import { designTheme } from '#lib/stores/design-theme-store.svelte.js';
	import {
		COLOR_VISION_IDS,
		RADIUS_IDS,
		ROUTE_TRANSITION_IDS,
		ROUTE_TRANSITION_SPEED_IDS,
		THEME_MODE_IDS,
		THEME_PALETTES,
		TRANSITION_DIRECTIONS,
		type ColorVisionMode,
		type RadiusId,
		type RouteTransitionId,
		type RouteTransitionSpeedId,
		type ThemeMode,
		type TransitionDirection
	} from '#lib/themes/design-theme.js';

	type IconComp = Component<{ class?: string }>;

	let open = $state(false);

	const MODE_ICONS: Record<ThemeMode, IconComp> = { system: Monitor, light: Sun, dark: Moon };
	const VISION_ICONS: Record<ColorVisionMode, IconComp> = {
		normal: Eye,
		grayscale: Contrast,
		'color-weak': Glasses
	};
	const DIRECTION_ICONS: Record<TransitionDirection, IconComp> = {
		ltr: ArrowLeftRight,
		rtl: ArrowRightLeft,
		ttb: ArrowUpDown,
		btt: ArrowDownUp
	};
	const ROUTE_ICONS: Record<RouteTransitionId, IconComp> = {
		none: Ban,
		fade: Contrast,
		glide: MoveHorizontal,
		rise: MoveUp,
		zoom: ZoomIn,
		reveal: Scan,
		cover: ChevronsRight,
		circle: Aperture,
		blur: Focus
	};
	const SPEED_ICONS: Record<RouteTransitionSpeedId, IconComp> = {
		slow: Snail,
		normal: Gauge,
		fast: Rabbit
	};
	const RADIUS_ICONS: Record<RadiusId, IconComp> = {
		none: Square,
		small: SquareRoundCorner,
		medium: Squircle,
		large: Circle
	};

	let resetting = $state(false);

	async function handleReset() {
		if (resetting) return;

		resetting = true;

		try {
			await designTheme.resetPreferences();
			toast.success(t('layout.prefs.resetSuccess'));
		} finally {
			resetting = false;
		}
	}
</script>

<Sheet.Root bind:open>
	<Sheet.Trigger
		class="inline-flex size-8 items-center justify-center rounded-md hover:bg-muted"
		aria-label={t('layout.prefs.title')}
	>
		<PaintBucket class="size-4" />
	</Sheet.Trigger>
	<Sheet.Content side="right" closeLabel={t('common.close')} class="sm:max-w-sm">
		<Sheet.Header>
			<Sheet.Title>{t('layout.prefs.title')}</Sheet.Title>
		</Sheet.Header>
		<div class="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-4">
			<!-- 1. 主题色 -->
			<section class="flex flex-col gap-2.5">
				<div class="flex items-center justify-between gap-2">
					<h3 class="text-sm font-medium">{t('layout.prefs.themeColor.label')}</h3>
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label={t('layout.prefs.themeColor.random')}
						onclick={() => designTheme.randomDesignTheme()}
					>
						<Shuffle class="size-4" />
					</Button>
				</div>
				<div class="grid grid-cols-6 gap-2">
					{#each THEME_PALETTES as palette (palette.id)}
						{@const active = designTheme.designThemeId === palette.id}
						<button
							type="button"
							class="flex size-8 items-center justify-center rounded-full border border-border transition-transform hover:scale-110 {active
								? 'ring-2 ring-ring ring-offset-2 ring-offset-background'
								: ''}"
							style={`background-color: ${palette.accentHex}`}
							aria-label={t(palette.labelKey)}
							title={t(palette.labelKey)}
							aria-pressed={active}
							onclick={() => designTheme.setDesignTheme(palette.id)}
						>
							{#if active}
								<Check class="size-4 text-primary-foreground drop-shadow" />
							{/if}
						</button>
					{/each}
				</div>
			</section>

			<!-- 2. 主题模式 -->
			<section class="flex flex-col gap-2.5">
				<h3 class="text-sm font-medium">{t('layout.prefs.themeMode.label')}</h3>
				<div class="grid grid-cols-3 gap-2">
					{#each THEME_MODE_IDS as mode (mode)}
						{@const OptionIcon = MODE_ICONS[mode]}
						{@const active = designTheme.themeMode === mode}
						<Button
							variant={active ? 'default' : 'outline'}
							size="sm"
							class="h-auto flex-col gap-1.5 py-2.5"
							aria-pressed={active}
							onclick={() => designTheme.setThemeMode(mode)}
						>
							<OptionIcon class="size-4" />
							<span class="text-xs">{t(`layout.prefs.themeMode.${mode}`)}</span>
						</Button>
					{/each}
				</div>
			</section>

			<!-- 3. 色彩模式 -->
			<section class="flex flex-col gap-2.5">
				<h3 class="text-sm font-medium">{t('layout.prefs.colorVision.label')}</h3>
				<div class="grid grid-cols-3 gap-2">
					{#each COLOR_VISION_IDS as mode (mode)}
						{@const OptionIcon = VISION_ICONS[mode]}
						{@const active = designTheme.colorVision === mode}
						<Button
							variant={active ? 'default' : 'outline'}
							size="sm"
							class="h-auto flex-col gap-1.5 py-2.5"
							aria-pressed={active}
							onclick={() => designTheme.setColorVision(mode)}
						>
							<OptionIcon class="size-4" />
							<span class="truncate text-xs">
								{t(
									mode === 'color-weak'
										? 'layout.prefs.colorVision.colorWeak'
										: `layout.prefs.colorVision.${mode}`
								)}
							</span>
						</Button>
					{/each}
				</div>
			</section>

			<!-- 4. 主题动画方向 -->
			<section class="flex flex-col gap-2.5">
				<h3 class="text-sm font-medium">{t('layout.prefs.direction.label')}</h3>
				<div class="grid grid-cols-4 gap-2">
					{#each TRANSITION_DIRECTIONS as direction (direction)}
						{@const OptionIcon = DIRECTION_ICONS[direction]}
						{@const active = designTheme.transitionDirection === direction}
						<Button
							variant={active ? 'default' : 'outline'}
							size="sm"
							class="h-auto flex-col gap-1.5 py-2"
							aria-pressed={active}
							onclick={() => designTheme.setTransitionDirection(direction)}
						>
							<OptionIcon class="size-4" />
							<span class="text-xs">{t(`layout.prefs.direction.${direction}`)}</span>
						</Button>
					{/each}
				</div>
			</section>

			<!-- 5. 页面切换动画 -->
			<section class="flex flex-col gap-2.5">
				<h3 class="text-sm font-medium">{t('layout.prefs.routeTransition.label')}</h3>
				<div class="grid grid-cols-3 gap-2">
					{#each ROUTE_TRANSITION_IDS as id (id)}
						{@const OptionIcon = ROUTE_ICONS[id]}
						{@const active = designTheme.routeTransition === id}
						<Button
							variant={active ? 'default' : 'outline'}
							size="sm"
							class="h-auto flex-col gap-1.5 py-2.5"
							aria-pressed={active}
							onclick={() => designTheme.setRouteTransition(id)}
						>
							<OptionIcon class="size-4" />
							<span class="truncate text-xs">{t(`layout.prefs.routeTransition.${id}`)}</span>
						</Button>
					{/each}
				</div>
			</section>

			<!-- 6. 页面切换速度 -->
			<section class="flex flex-col gap-2.5">
				<h3 class="text-sm font-medium">{t('layout.prefs.speed.label')}</h3>
				<div class="grid grid-cols-3 gap-2">
					{#each ROUTE_TRANSITION_SPEED_IDS as speed (speed)}
						{@const OptionIcon = SPEED_ICONS[speed]}
						{@const active = designTheme.routeTransitionSpeed === speed}
						<Button
							variant={active ? 'default' : 'outline'}
							size="sm"
							class="h-auto flex-col gap-1.5 py-2.5"
							aria-pressed={active}
							onclick={() => designTheme.setRouteTransitionSpeed(speed)}
						>
							<OptionIcon class="size-4" />
							<span class="text-xs">{t(`layout.prefs.speed.${speed}`)}</span>
						</Button>
					{/each}
				</div>
			</section>

			<!-- 7. 圆角 -->
			<section class="flex flex-col gap-2.5">
				<h3 class="text-sm font-medium">{t('layout.prefs.radius.label')}</h3>
				<div class="grid grid-cols-4 gap-2">
					{#each RADIUS_IDS as radius (radius)}
						{@const OptionIcon = RADIUS_ICONS[radius]}
						{@const active = designTheme.radius === radius}
						<Button
							variant={active ? 'default' : 'outline'}
							size="sm"
							class="h-auto flex-col gap-1.5 py-2"
							aria-pressed={active}
							onclick={() => designTheme.setRadius(radius)}
						>
							<OptionIcon class="size-4" />
							<span class="text-xs">{t(`layout.prefs.radius.${radius}`)}</span>
						</Button>
					{/each}
				</div>
			</section>

			<!-- 8. 显示多标签页 -->
			<section class="flex items-center justify-between gap-4 rounded-xl border border-border p-3">
				<div class="flex min-w-0 flex-col gap-0.5">
					<span class="text-sm font-medium">{t('layout.prefs.showTabs.label')}</span>
					<span class="text-xs text-muted-foreground">{t('layout.prefs.showTabs.tooltip')}</span>
				</div>
				<Switch
					checked={designTheme.showTabs}
					aria-label={t('layout.prefs.showTabs.label')}
					onCheckedChange={(checked: boolean) => designTheme.setShowTabs(checked)}
				/>
			</section>
		</div>
		<Sheet.Footer>
			<Button variant="destructive" class="w-full" disabled={resetting} onclick={handleReset}>
				<RotateCcw class="size-4" />
				{t('layout.prefs.reset')}
			</Button>
		</Sheet.Footer>
	</Sheet.Content>
</Sheet.Root>
