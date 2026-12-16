import { tick } from 'svelte';
import { setMode } from 'mode-watcher';
import {
	clipFrom,
	DEFAULT_PREFERENCES,
	DESIGN_THEME_STORAGE_KEYS,
	THEME_PALETTES,
	isColorVisionMode,
	isDesignThemeId,
	isRadiusId,
	isRouteTransition,
	isRouteTransitionSpeed,
	isThemeMode,
	isTransitionDirection,
	type ColorVisionMode,
	type RadiusId,
	type ResolvedTheme,
	type RouteTransitionId,
	type RouteTransitionSpeedId,
	type ThemeMode,
	type TransitionDirection
} from '#lib/themes/design-theme.js';

function readStorage(key: string): string | null {
	if (typeof window === 'undefined') return null;

	try {
		return window.localStorage.getItem(key);
	} catch {
		return null;
	}
}

function writeStorage(key: string, value: string): void {
	if (typeof window === 'undefined') return;

	try {
		window.localStorage.setItem(key, value);
	} catch {
		// 存储不可用时静默降级为会话内生效
	}
}

export function getSystemPreference(): ResolvedTheme {
	if (typeof window === 'undefined' || !window.matchMedia) return 'light';

	return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyThemeToDOM(themeId: string): void {
	const root = document.documentElement;

	if (themeId === 'default' || !isDesignThemeId(themeId)) {
		root.removeAttribute('data-design-theme');
	} else {
		root.setAttribute('data-design-theme', themeId);
	}
}

function applyThemeModeToDOM(resolved: ResolvedTheme): void {
	const root = document.documentElement;

	root.classList.remove('light', 'dark');
	root.classList.add(resolved);
	// 用自有属性名而非 data-theme：Unovis 内置暗色主题选择器匹配 html[data-theme="dark"] 会覆盖语义 token
	root.setAttribute('data-design-mode', resolved);
}

function applyColorVisionToDOM(mode: ColorVisionMode): void {
	const root = document.documentElement;

	if (mode === 'normal') {
		root.removeAttribute('data-color-vision');
	} else {
		root.setAttribute('data-color-vision', mode);
	}
}

function applyRadiusToDOM(radius: RadiusId): void {
	const root = document.documentElement;

	if (radius === DEFAULT_PREFERENCES.radius) {
		root.removeAttribute('data-radius');
	} else {
		root.setAttribute('data-radius', radius);
	}
}

function applyRouteTransitionToDOM(id: RouteTransitionId): void {
	const root = document.documentElement;

	if (id === 'none') {
		root.removeAttribute('data-route-transition');
	} else {
		root.setAttribute('data-route-transition', id);
	}
}

function applyRouteTransitionSpeedToDOM(speed: RouteTransitionSpeedId): void {
	const root = document.documentElement;

	if (speed === 'normal') {
		root.removeAttribute('data-rt-speed');
	} else {
		root.setAttribute('data-rt-speed', speed);
	}
}

/**
 * 主题色 / 模式 / 色彩模式切换的 View Transition 揭示编排（对齐 React runViewTransition）：
 * - 不支持 startViewTransition 时直接同步执行 mutate；
 * - 启动前临时摘掉 data-route-transition，避免路由动画误命中，结束后还原；
 * - update 回调里 mutate 后 await tick()，让 Svelte DOM 提交后再捕获新帧。
 */
async function runViewTransition(
	mutate: () => void,
	direction: TransitionDirection
): Promise<void> {
	if (typeof document === 'undefined' || typeof document.startViewTransition !== 'function') {
		mutate();
		return;
	}

	const root = document.documentElement;
	const routeAttr = root.getAttribute('data-route-transition');

	if (routeAttr) root.removeAttribute('data-route-transition');

	root.setAttribute('data-theme-transition', direction);
	root.style.setProperty('--tt-from', clipFrom(direction));

	try {
		const transition = document.startViewTransition(async () => {
			mutate();
			await tick();
		});

		await transition.finished.catch(() => {});
	} catch {
		// 快速连续切换时旧 VT 被 skip：吞掉 AbortError，状态与 DOM 已由 mutate 写入
	} finally {
		root.removeAttribute('data-theme-transition');
		root.style.removeProperty('--tt-from');

		if (routeAttr && !root.hasAttribute('data-route-transition')) {
			root.setAttribute('data-route-transition', routeAttr);
		}
	}
}

/**
 * 设计偏好状态（Svelte 5 runes，对齐 React design-theme-store）：
 * 8 项持久化偏好 + 1 项重置；写入时机 = state + DOM + localStorage 同步完成。
 * 主题模式经 mode-watcher 的 setMode 同步其 mode store（侧栏 logo / sonner 依赖），
 * 同时由本 store 同步落 `.dark` / `data-design-mode`，保证揭示动画内新帧立即可见。
 */
class DesignThemeStore {
	designThemeId = $state<string>(DEFAULT_PREFERENCES.designThemeId);
	themeMode = $state<ThemeMode>(DEFAULT_PREFERENCES.themeMode);
	colorVision = $state<ColorVisionMode>(DEFAULT_PREFERENCES.colorVision);
	transitionDirection = $state<TransitionDirection>(DEFAULT_PREFERENCES.transitionDirection);
	routeTransition = $state<RouteTransitionId>(DEFAULT_PREFERENCES.routeTransition);
	routeTransitionSpeed = $state<RouteTransitionSpeedId>(DEFAULT_PREFERENCES.routeTransitionSpeed);
	radius = $state<RadiusId>(DEFAULT_PREFERENCES.radius);
	showTabs = $state<boolean>(DEFAULT_PREFERENCES.showTabs);
	systemPreference = $state<ResolvedTheme>('light');

	get resolvedTheme(): ResolvedTheme {
		return this.themeMode === 'system' ? this.systemPreference : this.themeMode;
	}

	setDesignTheme = (id: string) => {
		const validId = isDesignThemeId(id) ? id : 'default';

		void runViewTransition(() => {
			this.designThemeId = validId;
			applyThemeToDOM(validId);
			writeStorage(DESIGN_THEME_STORAGE_KEYS.designThemeId, validId);
		}, this.transitionDirection);
	};

	setThemeMode = (mode: ThemeMode) => {
		const validMode = isThemeMode(mode) ? mode : 'system';

		if (validMode === this.themeMode) return;

		const targetResolved: ResolvedTheme =
			validMode === 'system' ? getSystemPreference() : validMode;
		const currentResolved: ResolvedTheme =
			typeof document !== 'undefined' && document.documentElement.classList.contains('dark')
				? 'dark'
				: 'light';

		if (targetResolved === currentResolved) {
			this.themeMode = validMode;
			setMode(validMode);
			writeStorage(DESIGN_THEME_STORAGE_KEYS.themeMode, validMode);
			return;
		}

		void runViewTransition(() => {
			this.themeMode = validMode;
			this.systemPreference = getSystemPreference();
			applyThemeModeToDOM(targetResolved);
			setMode(validMode);
			writeStorage(DESIGN_THEME_STORAGE_KEYS.themeMode, validMode);
		}, this.transitionDirection);
	};

	/** 不播揭示动画的主题模式切换（命令面板走 setThemeMode，保留动画） */
	applyThemeModeInstant = (mode: ThemeMode) => {
		const validMode = isThemeMode(mode) ? mode : 'system';
		const resolved = validMode === 'system' ? getSystemPreference() : validMode;

		applyThemeModeToDOM(resolved);
		setMode(validMode);
		writeStorage(DESIGN_THEME_STORAGE_KEYS.themeMode, validMode);
		this.themeMode = validMode;
	};

	setColorVision = (mode: ColorVisionMode) => {
		const valid = isColorVisionMode(mode) ? mode : 'normal';

		if (valid === this.colorVision) return;

		void runViewTransition(() => {
			this.colorVision = valid;
			applyColorVisionToDOM(valid);
			writeStorage(DESIGN_THEME_STORAGE_KEYS.colorVision, valid);
		}, this.transitionDirection);
	};

	setTransitionDirection = (direction: TransitionDirection) => {
		const valid = isTransitionDirection(direction) ? direction : 'ltr';

		this.transitionDirection = valid;
		writeStorage(DESIGN_THEME_STORAGE_KEYS.transitionDirection, valid);
	};

	setRouteTransition = (id: RouteTransitionId) => {
		const valid = isRouteTransition(id) ? id : 'none';

		this.routeTransition = valid;
		applyRouteTransitionToDOM(valid);
		writeStorage(DESIGN_THEME_STORAGE_KEYS.routeTransition, valid);
	};

	setRouteTransitionSpeed = (speed: RouteTransitionSpeedId) => {
		const valid = isRouteTransitionSpeed(speed) ? speed : 'normal';

		this.routeTransitionSpeed = valid;
		applyRouteTransitionSpeedToDOM(valid);
		writeStorage(DESIGN_THEME_STORAGE_KEYS.routeTransitionSpeed, valid);
	};

	setRadius = (radius: RadiusId) => {
		const valid = isRadiusId(radius) ? radius : 'medium';

		this.radius = valid;
		applyRadiusToDOM(valid);
		writeStorage(DESIGN_THEME_STORAGE_KEYS.radius, valid);
	};

	setShowTabs = (show: boolean) => {
		this.showTabs = show;
		writeStorage(DESIGN_THEME_STORAGE_KEYS.showTabs, show ? '1' : '0');
	};

	resetPreferences = async (): Promise<void> => {
		const direction = this.transitionDirection;
		const systemPreference = getSystemPreference();

		await runViewTransition(() => {
			this.colorVision = DEFAULT_PREFERENCES.colorVision;
			this.designThemeId = DEFAULT_PREFERENCES.designThemeId;
			this.radius = DEFAULT_PREFERENCES.radius;
			this.transitionDirection = DEFAULT_PREFERENCES.transitionDirection;
			this.routeTransition = DEFAULT_PREFERENCES.routeTransition;
			this.routeTransitionSpeed = DEFAULT_PREFERENCES.routeTransitionSpeed;
			this.showTabs = DEFAULT_PREFERENCES.showTabs;
			this.themeMode = DEFAULT_PREFERENCES.themeMode;
			this.systemPreference = systemPreference;

			applyColorVisionToDOM('normal');
			applyThemeToDOM('default');
			applyRadiusToDOM('medium');
			applyRouteTransitionToDOM('glide');
			applyRouteTransitionSpeedToDOM('normal');
			applyThemeModeToDOM(systemPreference);
			setMode('system');

			writeStorage(DESIGN_THEME_STORAGE_KEYS.designThemeId, 'default');
			writeStorage(DESIGN_THEME_STORAGE_KEYS.colorVision, 'normal');
			writeStorage(DESIGN_THEME_STORAGE_KEYS.radius, 'medium');
			writeStorage(DESIGN_THEME_STORAGE_KEYS.transitionDirection, 'ltr');
			writeStorage(DESIGN_THEME_STORAGE_KEYS.routeTransition, 'glide');
			writeStorage(DESIGN_THEME_STORAGE_KEYS.routeTransitionSpeed, 'normal');
			writeStorage(DESIGN_THEME_STORAGE_KEYS.showTabs, '1');
			writeStorage(DESIGN_THEME_STORAGE_KEYS.themeMode, 'system');
		}, direction);

		// runViewTransition 的 finally 会还原启动前的 data-route-transition；重置后校正为 glide
		applyRouteTransitionToDOM(this.routeTransition);
	};

	/** 随机切换主题色（排除当前激活项） */
	randomDesignTheme = () => {
		const candidates = THEME_PALETTES.filter((palette) => palette.id !== this.designThemeId);

		if (candidates.length === 0) return;

		const random = candidates[Math.floor(Math.random() * candidates.length)];

		this.setDesignTheme(random.id);
	};
}

export const designTheme = new DesignThemeStore();

/** 启动初始化（渲染前恢复 8 项偏好并落 DOM；注册系统明暗监听） */
export function initDesignTheme(): void {
	if (typeof window === 'undefined') return;

	const storedThemeId = readStorage(DESIGN_THEME_STORAGE_KEYS.designThemeId);
	const designThemeId = isDesignThemeId(storedThemeId) ? storedThemeId : 'default';
	const storedThemeMode = readStorage(DESIGN_THEME_STORAGE_KEYS.themeMode);
	const themeMode = isThemeMode(storedThemeMode) ? storedThemeMode : 'system';
	const storedColorVision = readStorage(DESIGN_THEME_STORAGE_KEYS.colorVision);
	const colorVision = isColorVisionMode(storedColorVision) ? storedColorVision : 'normal';
	const storedDirection = readStorage(DESIGN_THEME_STORAGE_KEYS.transitionDirection);
	const transitionDirection = isTransitionDirection(storedDirection) ? storedDirection : 'ltr';
	const storedRouteTransition = readStorage(DESIGN_THEME_STORAGE_KEYS.routeTransition);
	const routeTransition = isRouteTransition(storedRouteTransition)
		? storedRouteTransition
		: 'glide';
	const storedSpeed = readStorage(DESIGN_THEME_STORAGE_KEYS.routeTransitionSpeed);
	const routeTransitionSpeed = isRouteTransitionSpeed(storedSpeed) ? storedSpeed : 'normal';
	const storedRadius = readStorage(DESIGN_THEME_STORAGE_KEYS.radius);
	const radius = isRadiusId(storedRadius) ? storedRadius : 'medium';
	const showTabs = readStorage(DESIGN_THEME_STORAGE_KEYS.showTabs) !== '0';
	const systemPreference = getSystemPreference();

	applyColorVisionToDOM(colorVision);
	applyThemeToDOM(designThemeId);
	applyRadiusToDOM(radius);
	applyRouteTransitionToDOM(routeTransition);
	applyRouteTransitionSpeedToDOM(routeTransitionSpeed);
	applyThemeModeToDOM(themeMode === 'system' ? systemPreference : themeMode);
	setMode(themeMode);

	designTheme.designThemeId = designThemeId;
	designTheme.themeMode = themeMode;
	designTheme.colorVision = colorVision;
	designTheme.transitionDirection = transitionDirection;
	designTheme.routeTransition = routeTransition;
	designTheme.routeTransitionSpeed = routeTransitionSpeed;
	designTheme.radius = radius;
	designTheme.showTabs = showTabs;
	designTheme.systemPreference = systemPreference;

	window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
		const next = getSystemPreference();

		designTheme.systemPreference = next;

		if (designTheme.themeMode === 'system') {
			applyThemeModeToDOM(next);
		}
	});
}
