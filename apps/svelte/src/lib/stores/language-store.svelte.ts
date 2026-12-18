import { i18n, isLanguage, type Language } from '#lib/i18n/index.js';
import { tabsStore } from '#lib/stores/tabs-store.svelte.js';

const LANGUAGE_KEY = 'better-admin-language';

function readLanguageFromStorage(): Language {
	if (typeof window === 'undefined') return 'zh-CN';

	const stored = localStorage.getItem(LANGUAGE_KEY);

	return isLanguage(stored) ? stored : 'zh-CN';
}

/**
 * 语言状态（Svelte 5 runes）：切换语言即时生效并持久化。
 * - store 状态更新触发使用 t() 的模板重渲染（经 i18n reactive 桥）；
 * - 同步 localStorage、i18next.changeLanguage 与 <html lang>。
 */
class LanguageStore {
	language = $state<Language>(readLanguageFromStorage());

	setLanguage = (language: Language) => {
		const valid = isLanguage(language) ? language : 'zh-CN';

		this.language = valid;

		if (typeof window !== 'undefined') {
			localStorage.setItem(LANGUAGE_KEY, valid);
		}

		document.documentElement.lang = valid;
		void i18n.changeLanguage(valid);
		// 对齐 React：语言切换清空标签标题快照，由布局按新语言重新回填
		tabsStore.clearTabsCache();
	};
}

export const languageStore = new LanguageStore();

/**
 * 渲染前同步初始化（防首屏闪烁）：读 localStorage（非法值收窄 zh-CN）→
 * 同步 store → 设置 <html lang>，返回启动语言供 initI18n 使用。
 */
export function initLanguage(): Language {
	const stored = readLanguageFromStorage();

	if (typeof document !== 'undefined') {
		document.documentElement.lang = stored;
	}

	if (languageStore.language !== stored) {
		languageStore.language = stored;
	}

	return stored;
}
