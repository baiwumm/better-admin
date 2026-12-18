import { defineEnvVars } from '@sveltejs/kit/env';

/**
 * 应用级公开环境变量（SvelteKit 3 的 defineEnvVars；AGENTS §9 的 Svelte 例外：
 * 无 VITE_ 前缀，可见性由 public: true 显式声明，构建期值由 static: true 内联）。
 *
 * 命名与默认值对齐 React 端的 VITE_* 变量；本地默认连接 NestJS：
 * http://localhost:3000/api。未传入时使用默认值并在构建/启动期打印提示。
 */
function withDefault(name: string, fallback: string) {
	return (value: string | undefined): string => {
		if (value === undefined || value === '') {
			// 构建/启动期提示（只在缺少配置时出现一次，不影响正常构建）
			console.warn(`[env] ${name} 未设置，使用默认值：${fallback}`);

			return fallback;
		}

		return value;
	};
}

export const variables = defineEnvVars({
	/** 站点名称（品牌名），部署时可覆盖 */
	APP_NAME: {
		public: true,
		static: true,
		description: '站点名称（品牌名），如 Better Admin',
		schema: withDefault('APP_NAME', 'Better Admin')
	},
	/** 站点描述 */
	APP_DESC: {
		public: true,
		static: true,
		description: '站点描述（登录页品牌区 / meta description）',
		schema: withDefault('APP_DESC', '一个探索多技术栈全栈开发的 Admin 项目。')
	},
	/** 后端 API Base URL（含全局前缀 /api） */
	API_BASE_URL: {
		public: true,
		static: true,
		description: '后端 API Base URL（含全局前缀 /api），默认 http://localhost:3000/api',
		schema: withDefault('API_BASE_URL', 'http://localhost:3000/api')
	},
	/** 官方文档站（侧栏快捷链接） */
	DOCS_URL: {
		public: true,
		static: true,
		description: '官方文档站地址',
		schema: withDefault('DOCS_URL', 'https://www.better-admin.cc')
	},
	/** 作者博客（侧栏快捷链接） */
	BLOG_URL: {
		public: true,
		static: true,
		description: '作者博客地址',
		schema: withDefault('BLOG_URL', 'https://www.baiwumm.com')
	}
});
