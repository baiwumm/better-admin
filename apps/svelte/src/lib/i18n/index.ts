import type { TOptions } from 'i18next';

import { FALLBACK_LANGUAGE, i18n, isLanguage } from './config';
import { i18nState } from './reactive.svelte';

/**
 * 取词（响应式）：在 Svelte 模板 / 派生中调用时，会自动订阅语言变化并重渲染。
 * 组件与模块级都从 '#lib/i18n/index.js' 单点引入。
 */
export function t(key: string, options?: TOptions): string {
	// 读取版本号建立响应式依赖（值本身不参与计算）
	void i18nState.version;

	return options ? i18n.t(key, options) : i18n.t(key);
}

/**
 * 延迟求值的容错取词：i18n 未初始化（或初始化异常）时回退到调用方提供的
 * fallback 文案，保证任何时刻用户至少能看到原文而非空串或报错。
 * 典型用例：api-client 的错误信息（模块加载早于首屏渲染，不能定义常量时取词）。
 */
export function getErrorMessage(
	key: string,
	fallback: string,
	options?: TOptions
): string {
	if (!i18n.isInitialized) return fallback;

	const translated = options ? i18n.t(key, options) : i18n.t(key);

	// 未命中 key 时 i18next 会回显 key 本身，此时也退回 fallback
	return translated === key ? fallback : translated;
}

/**
 * 初始化 i18n 实例（首屏渲染前调用一次）。资源为静态打包，await 无网络开销。
 */
export async function initI18n(language?: string): Promise<void> {
	if (i18n.isInitialized) return;

	await i18n.init({
		lng: isLanguage(language) ? language : FALLBACK_LANGUAGE
	});
}

export {
	FALLBACK_LANGUAGE,
	i18n,
	SUPPORTED_LANGUAGES,
	isLanguage,
	type Language
} from './config';
