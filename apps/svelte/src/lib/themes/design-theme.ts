/**
 * 设计偏好纯常量与算法（对齐 React 端 design-theme-store / themes）：
 * 主题色色板、圆角 4 档、路由动画 9 预设、速度 3 档、主题揭示方向 4 向。
 * 不依赖框架，可单测。
 */
export type ThemeMode = 'system' | 'light' | 'dark';
export type ResolvedTheme = 'light' | 'dark';
export type ColorVisionMode = 'normal' | 'grayscale' | 'color-weak';
export type RadiusId = 'none' | 'small' | 'medium' | 'large';
export type TransitionDirection = 'ltr' | 'rtl' | 'ttb' | 'btt';
export type RouteTransitionId =
	'none' | 'fade' | 'glide' | 'rise' | 'zoom' | 'reveal' | 'cover' | 'circle' | 'blur';
export type RouteTransitionSpeedId = 'slow' | 'normal' | 'fast';

export interface ThemeColorPalette {
	id: string;
	labelKey: string;
	accentHex: string;
}

export const THEME_PALETTES: ThemeColorPalette[] = [
	{ id: 'default', labelKey: 'layout.prefs.themeColor.palettes.default', accentHex: '#0485f7' },
	{ id: 'sky', labelKey: 'layout.prefs.themeColor.palettes.sky', accentHex: '#00cbff' },
	{ id: 'lavender', labelKey: 'layout.prefs.themeColor.palettes.lavender', accentHex: '#c79ef7' },
	{ id: 'mint', labelKey: 'layout.prefs.themeColor.palettes.mint', accentHex: '#80dba2' },
	{ id: 'netflix', labelKey: 'layout.prefs.themeColor.palettes.netflix', accentHex: '#e50914' },
	{ id: 'uber', labelKey: 'layout.prefs.themeColor.palettes.uber', accentHex: '#000000' },
	{ id: 'spotify', labelKey: 'layout.prefs.themeColor.palettes.spotify', accentHex: '#1ed760' },
	{ id: 'coinbase', labelKey: 'layout.prefs.themeColor.palettes.coinbase', accentHex: '#0052ff' },
	{ id: 'airbnb', labelKey: 'layout.prefs.themeColor.palettes.airbnb', accentHex: '#ff385c' },
	{ id: 'discord', labelKey: 'layout.prefs.themeColor.palettes.discord', accentHex: '#5865f2' },
	{ id: 'rabbit', labelKey: 'layout.prefs.themeColor.palettes.rabbit', accentHex: '#FF6600' }
];

export const RADIUS_IDS: RadiusId[] = ['none', 'small', 'medium', 'large'];
export const DEFAULT_RADIUS_ID: RadiusId = 'medium';

export const TRANSITION_DIRECTIONS: TransitionDirection[] = ['ltr', 'rtl', 'ttb', 'btt'];

export const ROUTE_TRANSITION_IDS: RouteTransitionId[] = [
	'none',
	'fade',
	'glide',
	'rise',
	'zoom',
	'reveal',
	'cover',
	'circle',
	'blur'
];
export const ROUTE_TRANSITION_SPEED_IDS: RouteTransitionSpeedId[] = ['slow', 'normal', 'fast'];

export const COLOR_VISION_IDS: ColorVisionMode[] = ['normal', 'grayscale', 'color-weak'];

export const THEME_MODE_IDS: ThemeMode[] = ['system', 'light', 'dark'];

export const DESIGN_THEME_STORAGE_KEYS = {
	designThemeId: 'better-admin-design-theme',
	themeMode: 'better-admin-theme-mode',
	colorVision: 'better-admin-color-vision',
	transitionDirection: 'better-admin-transition-direction',
	routeTransition: 'better-admin-route-transition',
	routeTransitionSpeed: 'better-admin-route-transition-speed',
	radius: 'better-admin-radius',
	showTabs: 'better-admin-show-tabs'
} as const;

export const DEFAULT_PREFERENCES = {
	colorVision: 'normal' as ColorVisionMode,
	designThemeId: 'default',
	radius: 'medium' as RadiusId,
	transitionDirection: 'ltr' as TransitionDirection,
	routeTransition: 'glide' as RouteTransitionId,
	routeTransitionSpeed: 'normal' as RouteTransitionSpeedId,
	showTabs: true,
	themeMode: 'system' as ThemeMode
};

export function isThemeMode(value: unknown): value is ThemeMode {
	return value === 'system' || value === 'light' || value === 'dark';
}

export function isColorVisionMode(value: unknown): value is ColorVisionMode {
	return value === 'normal' || value === 'grayscale' || value === 'color-weak';
}

export function isRadiusId(value: unknown): value is RadiusId {
	return typeof value === 'string' && (RADIUS_IDS as string[]).includes(value);
}

export function isTransitionDirection(value: unknown): value is TransitionDirection {
	return typeof value === 'string' && (TRANSITION_DIRECTIONS as string[]).includes(value);
}

export function isRouteTransition(value: unknown): value is RouteTransitionId {
	return typeof value === 'string' && (ROUTE_TRANSITION_IDS as string[]).includes(value);
}

export function isRouteTransitionSpeed(value: unknown): value is RouteTransitionSpeedId {
	return typeof value === 'string' && (ROUTE_TRANSITION_SPEED_IDS as string[]).includes(value);
}

export function isDesignThemeId(value: unknown): value is string {
	return typeof value === 'string' && THEME_PALETTES.some((palette) => palette.id === value);
}

export function findPaletteIdByHex(hex: string): string {
	const found = THEME_PALETTES.find(
		(palette) => palette.accentHex.toLowerCase() === hex.toLowerCase()
	);

	return found?.id ?? 'default';
}

/** 主题色 / 模式揭示动画的起始裁剪形状（--tt-from） */
export function clipFrom(direction: TransitionDirection): string {
	switch (direction) {
		case 'rtl':
			return 'inset(0 0 0 100%)';
		case 'ttb':
			return 'inset(0 0 100% 0)';
		case 'btt':
			return 'inset(100% 0 0 0)';
		case 'ltr':
		default:
			return 'inset(0 100% 0 0)';
	}
}
