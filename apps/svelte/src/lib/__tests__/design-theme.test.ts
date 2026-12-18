import { describe, expect, it } from 'vitest';
import {
	clipFrom,
	DEFAULT_PREFERENCES,
	findPaletteIdByHex,
	isColorVisionMode,
	isDesignThemeId,
	isRadiusId,
	isRouteTransition,
	isRouteTransitionSpeed,
	isThemeMode,
	isTransitionDirection,
	THEME_PALETTES
} from '#lib/themes/design-theme.js';

describe('design-theme 纯配置与校验', () => {
	it('默认偏好对齐 React 端', () => {
		expect(DEFAULT_PREFERENCES).toEqual({
			colorVision: 'normal',
			designThemeId: 'default',
			radius: 'medium',
			transitionDirection: 'ltr',
			routeTransition: 'glide',
			routeTransitionSpeed: 'normal',
			showTabs: true,
			themeMode: 'system'
		});
	});

	it('色板共 11 项且 id / accentHex 唯一', () => {
		expect(THEME_PALETTES).toHaveLength(11);
		expect(new Set(THEME_PALETTES.map((palette) => palette.id)).size).toBe(11);
		expect(new Set(THEME_PALETTES.map((palette) => palette.accentHex.toLowerCase())).size).toBe(11);
	});

	it('hex 匹配大小写不敏感且未知回退 default', () => {
		expect(findPaletteIdByHex('#E50914')).toBe('netflix');
		expect(findPaletteIdByHex('#ff6600')).toBe('rabbit');
		expect(findPaletteIdByHex('#123456')).toBe('default');
	});

	it('各枚举校验器拒绝非法值', () => {
		expect(isThemeMode('system')).toBe(true);
		expect(isThemeMode('auto')).toBe(false);
		expect(isColorVisionMode('grayscale')).toBe(true);
		expect(isColorVisionMode('normal')).toBe(true);
		expect(isColorVisionMode('blue')).toBe(false);
		expect(isRadiusId('large')).toBe(true);
		expect(isRadiusId('xl')).toBe(false);
		expect(isTransitionDirection('btt')).toBe(true);
		expect(isTransitionDirection('up')).toBe(false);
		expect(isRouteTransition('glide')).toBe(true);
		expect(isRouteTransition('slide')).toBe(false);
		expect(isRouteTransitionSpeed('fast')).toBe(true);
		expect(isRouteTransitionSpeed('turbo')).toBe(false);
		expect(isDesignThemeId('uber')).toBe(true);
		expect(isDesignThemeId('neon')).toBe(false);
	});

	it('clipFrom 四个方向返回对应裁剪起点', () => {
		expect(clipFrom('ltr')).toBe('inset(0 100% 0 0)');
		expect(clipFrom('rtl')).toBe('inset(0 0 0 100%)');
		expect(clipFrom('ttb')).toBe('inset(0 0 100% 0)');
		expect(clipFrom('btt')).toBe('inset(100% 0 0 0)');
	});
});
