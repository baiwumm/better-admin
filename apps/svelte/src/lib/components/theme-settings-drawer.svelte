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
	import Info from '@lucide/svelte/icons/info';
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
	import * as ScrollArea from '#lib/components/ui/scroll-area/index.js';
	import * as Sheet from '#lib/components/ui/sheet/index.js';
	import { Switch } from '#lib/components/ui/switch/index.js';
	import * as ToggleGroup from '#lib/components/ui/toggle-group/index.js';
	import * as Tooltip from '#lib/components/ui/tooltip/index.js';
	import ThemePreview from '#lib/components/theme-preview.svelte';
	import { t } from '#lib/i18n/index.js';
	import { designTheme } from '#lib/stores/design-theme-store.svelte.js';
	import { cn } from '#lib/utils.js';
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

<!-- 配置项标题：标题 + Info 图标 Tooltip 说明（对齐 React PickerLabel，减少抽屉内常驻描述噪音） -->
{#snippet pickerLabel(labelKey: string, tooltipKey: string)}
	{@const label = t(labelKey)}
	<div class="flex items-center gap-1">
		<h3 class="text-sm font-medium">{label}</h3>
		<Tooltip.Root delayDuration={150}>
			<Tooltip.Trigger class="flex shrink-0" aria-label={`${label}${t('layout.prefs.ariaHint')}`}>
				<Info
					aria-hidden="true"
					class="size-3.5 text-muted-foreground transition-colors hover:text-foreground"
				/>
			</Tooltip.Trigger>
			<Tooltip.Content>{t(tooltipKey)}</Tooltip.Content>
		</Tooltip.Root>
	</div>
{/snippet}

<Sheet.Root bind:open>
	<Sheet.Trigger>
		{#snippet child({ props })}
			<!-- 与顶栏其它图标按钮一致：shadcn Button ghost + icon-sm（对齐 React ThemeSettingsDrawer） -->
			<Button {...props} variant="ghost" size="icon-sm" aria-label={t('layout.prefs.title')}>
				<PaintBucket />
			</Button>
		{/snippet}
	</Sheet.Trigger>
	<Sheet.Content side="right" closeLabel={t('common.close')} class="sm:max-w-sm">
		<Sheet.Header>
			<Sheet.Title>{t('layout.prefs.title')}</Sheet.Title>
		</Sheet.Header>
		<Tooltip.Provider delayDuration={150}>
			<ScrollArea.Root class="min-h-0 flex-1">
				<div class="flex flex-col gap-6 px-4">
					<!-- 1. 主题色 -->
					<section class="flex flex-col gap-2.5">
						<div class="flex items-center justify-between gap-2">
							{@render pickerLabel(
								'layout.prefs.themeColor.label',
								'layout.prefs.themeColor.tooltip'
							)}
							<Button
								variant="ghost"
								size="icon-sm"
								aria-label={t('layout.prefs.themeColor.random')}
								onclick={() => designTheme.randomDesignTheme()}
							>
								<Shuffle />
							</Button>
						</div>
						<ToggleGroup.Root
							type="single"
							spacing={2}
							value={designTheme.designThemeId}
							onValueChange={(next: string) => {
								if (next) designTheme.setDesignTheme(next);
							}}
							aria-label={t('layout.prefs.themeColor.label')}
							class="grid w-full grid-cols-6 gap-2"
						>
							{#each THEME_PALETTES as palette (palette.id)}
								{@const active = designTheme.designThemeId === palette.id}
								<ToggleGroup.Item
									value={palette.id}
									class={cn(
										'flex size-8 min-w-0 items-center justify-center rounded-full border border-border p-0 transition-transform hover:scale-110',
										active && 'ring-2 ring-ring ring-offset-2 ring-offset-background'
									)}
									style={`background-color: ${palette.accentHex}`}
									aria-label={t(palette.labelKey)}
									title={t(palette.labelKey)}
								>
									{#if active}
										<Check class="text-primary-foreground drop-shadow" />
									{/if}
								</ToggleGroup.Item>
							{/each}
						</ToggleGroup.Root>
					</section>

					<!-- 2. 主题模式（对齐 React ThemeModePicker：外观预览卡片 + 右上角单选指示器） -->
					<section class="flex flex-col gap-2.5">
						{@render pickerLabel('layout.prefs.themeMode.label', 'layout.prefs.themeMode.tooltip')}
						<div
							role="radiogroup"
							aria-label={t('layout.prefs.themeMode.label')}
							class="grid grid-cols-3 gap-x-3"
						>
							{#each THEME_MODE_IDS as mode (mode)}
								{@const OptionIcon = MODE_ICONS[mode]}
								{@const active = designTheme.themeMode === mode}
								<!-- 例外登记：主题模式预览卡为项目级自定义形态，由 sr-only 原生 radio 承载单选语义与方向键切换，不使用 ToggleGroup.Item -->
								<label
									class={cn(
										'relative mt-2 flex cursor-pointer flex-col rounded-lg border transition-all hover:scale-105 has-[:focus-visible]:border-primary has-[:focus-visible]:bg-primary/10',
										active ? 'border-primary bg-primary/10' : 'border-border'
									)}
								>
									<input
										type="radio"
										name="theme-mode"
										value={mode}
										checked={active}
										class="sr-only"
										onchange={() => designTheme.setThemeMode(mode)}
									/>
									<!-- 非浮层 z-index：选中指示器压在 ThemePreview 预览之上 -->
									<span
										class={cn(
											'absolute top-1 right-1 z-1 flex size-4 items-center justify-center rounded-full border transition-colors',
											active
												? 'border-primary bg-primary text-primary-foreground'
												: 'border-border bg-background'
										)}
									>
										{#if active}
											<Check class="size-3" />
										{/if}
									</span>
									<ThemePreview {mode} class="w-full rounded-lg" />
									<span class="my-1 flex w-full items-center justify-center gap-1">
										<OptionIcon class="size-4 text-muted-foreground" />
										<span class="text-xs">{t(`layout.prefs.themeMode.${mode}`)}</span>
									</span>
								</label>
							{/each}
						</div>
					</section>

					<!-- 3. 色彩模式 -->
					<section class="flex flex-col gap-2.5">
						{@render pickerLabel(
							'layout.prefs.colorVision.label',
							'layout.prefs.colorVision.tooltip'
						)}
						<ToggleGroup.Root
							type="single"
							variant="outline"
							size="sm"
							spacing={2}
							value={designTheme.colorVision}
							onValueChange={(next: string) => {
								if (next) designTheme.setColorVision(next as ColorVisionMode);
							}}
							aria-label={t('layout.prefs.colorVision.label')}
							class="grid w-full grid-cols-3 gap-2"
						>
							{#each COLOR_VISION_IDS as mode (mode)}
								{@const OptionIcon = VISION_ICONS[mode]}
								<ToggleGroup.Item value={mode} class="h-auto w-full min-w-0 gap-1 px-1 py-2">
									<OptionIcon class="size-3.5 shrink-0" />
									<span class="truncate text-xs">
										{t(
											mode === 'color-weak'
												? 'layout.prefs.colorVision.colorWeak'
												: `layout.prefs.colorVision.${mode}`
										)}
									</span>
								</ToggleGroup.Item>
							{/each}
						</ToggleGroup.Root>
					</section>

					<!-- 4. 主题动画方向 -->
					<section class="flex flex-col gap-2.5">
						{@render pickerLabel('layout.prefs.direction.label', 'layout.prefs.direction.tooltip')}
						<ToggleGroup.Root
							type="single"
							variant="outline"
							size="sm"
							spacing={2}
							value={designTheme.transitionDirection}
							onValueChange={(next: string) => {
								if (next) designTheme.setTransitionDirection(next as TransitionDirection);
							}}
							aria-label={t('layout.prefs.direction.label')}
							class="grid w-full grid-cols-4 gap-2"
						>
							{#each TRANSITION_DIRECTIONS as direction (direction)}
								{@const OptionIcon = DIRECTION_ICONS[direction]}
								<ToggleGroup.Item value={direction} class="h-auto w-full min-w-0 gap-1 px-1 py-2">
									<OptionIcon class="size-3.5 shrink-0" />
									<span class="truncate text-xs">{t(`layout.prefs.direction.${direction}`)}</span>
								</ToggleGroup.Item>
							{/each}
						</ToggleGroup.Root>
					</section>

					<!-- 5. 页面切换动画 -->
					<section class="flex flex-col gap-2.5">
						{@render pickerLabel(
							'layout.prefs.routeTransition.label',
							'layout.prefs.routeTransition.tooltip'
						)}
						<ToggleGroup.Root
							type="single"
							variant="outline"
							size="sm"
							spacing={2}
							value={designTheme.routeTransition}
							onValueChange={(next: string) => {
								if (next) designTheme.setRouteTransition(next as RouteTransitionId);
							}}
							aria-label={t('layout.prefs.routeTransition.label')}
							class="grid w-full grid-cols-3 gap-2"
						>
							{#each ROUTE_TRANSITION_IDS as id (id)}
								{@const OptionIcon = ROUTE_ICONS[id]}
								<ToggleGroup.Item value={id} class="h-auto w-full min-w-0 gap-1 px-1 py-2">
									<OptionIcon class="size-3.5 shrink-0" />
									<span class="truncate text-xs">{t(`layout.prefs.routeTransition.${id}`)}</span>
								</ToggleGroup.Item>
							{/each}
						</ToggleGroup.Root>
					</section>

					<!-- 6. 页面切换速度 -->
					<section class="flex flex-col gap-2.5">
						{@render pickerLabel('layout.prefs.speed.label', 'layout.prefs.speed.tooltip')}
						<ToggleGroup.Root
							type="single"
							variant="outline"
							size="sm"
							spacing={2}
							value={designTheme.routeTransitionSpeed}
							onValueChange={(next: string) => {
								if (next) designTheme.setRouteTransitionSpeed(next as RouteTransitionSpeedId);
							}}
							aria-label={t('layout.prefs.speed.label')}
							class="grid w-full grid-cols-3 gap-2"
						>
							{#each ROUTE_TRANSITION_SPEED_IDS as speed (speed)}
								{@const OptionIcon = SPEED_ICONS[speed]}
								<ToggleGroup.Item value={speed} class="h-auto w-full min-w-0 gap-1 px-1 py-2">
									<OptionIcon class="size-3.5 shrink-0" />
									<span class="truncate text-xs">{t(`layout.prefs.speed.${speed}`)}</span>
								</ToggleGroup.Item>
							{/each}
						</ToggleGroup.Root>
					</section>

					<!-- 7. 圆角 -->
					<section class="flex flex-col gap-2.5">
						{@render pickerLabel('layout.prefs.radius.label', 'layout.prefs.radius.tooltip')}
						<ToggleGroup.Root
							type="single"
							variant="outline"
							size="sm"
							spacing={2}
							value={designTheme.radius}
							onValueChange={(next: string) => {
								if (next) designTheme.setRadius(next as RadiusId);
							}}
							aria-label={t('layout.prefs.radius.label')}
							class="grid w-full grid-cols-4 gap-2"
						>
							{#each RADIUS_IDS as radius (radius)}
								{@const OptionIcon = RADIUS_ICONS[radius]}
								<ToggleGroup.Item value={radius} class="h-auto w-full min-w-0 gap-1 px-1 py-2">
									<OptionIcon class="size-3.5 shrink-0" />
									<span class="truncate text-xs">{t(`layout.prefs.radius.${radius}`)}</span>
								</ToggleGroup.Item>
							{/each}
						</ToggleGroup.Root>
					</section>

					<!-- 8. 显示多标签页 -->
					<section class="flex items-center justify-between gap-4">
						{@render pickerLabel('layout.prefs.showTabs.label', 'layout.prefs.showTabs.tooltip')}
						<Switch
							checked={designTheme.showTabs}
							aria-label={t('layout.prefs.showTabs.label')}
							onCheckedChange={(checked: boolean) => designTheme.setShowTabs(checked)}
						/>
					</section>
				</div>
			</ScrollArea.Root>
		</Tooltip.Provider>
		<Sheet.Footer>
			<Button variant="destructive" class="w-full" disabled={resetting} onclick={handleReset}>
				<RotateCcw data-icon="inline-start" />
				{t('layout.prefs.reset')}
			</Button>
		</Sheet.Footer>
	</Sheet.Content>
</Sheet.Root>
