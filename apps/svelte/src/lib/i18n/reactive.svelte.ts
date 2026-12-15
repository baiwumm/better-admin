import { i18n } from './config';

/**
 * i18n 响应式桥（Svelte 5 runes）：
 * - t() 读取 i18nState.version 以建立模板/派生的响应依赖；
 * - i18next 触发 languageChanged 时递增 version，所有使用 t() 的模板与派生值
 *   立即重渲染（语言切换即时生效，无需刷新页面）。
 */
export const i18nState = $state({ version: 0 });

i18n.on('languageChanged', () => {
	i18nState.version += 1;
});
