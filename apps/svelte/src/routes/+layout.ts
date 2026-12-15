import { initI18n } from '#lib/i18n/index.js';
import { initLanguage } from '#lib/stores/language-store.svelte.js';

// 纯前端 SPA 模式（AGENTS §22）：关闭 SSR，由 adapter-static 的 fallback 页接管深链
export const ssr = false;

export async function load() {
	// 渲染前同步恢复语言并完成 i18next 初始化（资源静态打包，await 无网络开销）
	const language = initLanguage();

	await initI18n(language);

	return {};
}
