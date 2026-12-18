import { APP_DESC, APP_NAME, API_BASE_URL, BLOG_URL, DOCS_URL } from '$app/env/public';

import pkg from '../../package.json';

/**
 * 仓库标识真源：本端 package.json 的 `repository.url`（各端同值）。
 * owner 与仓库名由这一处解析，GitHub 链接不再往源码里散字面量。
 * ⚠️ 不可改用 `pkg.name` 推导：各应用包名带端后缀（better-admin-svelte 等），
 * 与仓库名 better-admin 并不相同。
 */
function parseGitHubRepo(url: string): { owner: string; name: string } {
	const matched = /github\.com[/:]([^/]+)\/([^/]+?)(?:\.git)?$/.exec(url);

	if (!matched) {
		throw new Error(`package.json repository.url 解析失败：${url}`);
	}

	return { owner: matched[1], name: matched[2] };
}

const repo = parseGitHubRepo(pkg.repository.url);

/**
 * 应用级环境变量访问（SvelteKit 3 defineEnvVars，见 src/env.ts）。
 * 业务代码统一从 '#lib/env.js' 读取，不直接拼 $app/env/public。
 */
export const ENV = {
	/** 站点名称（品牌名），如 "Better Admin" */
	appName: APP_NAME,
	appDesc: APP_DESC,
	/** 后端 API Base URL（含全局前缀 /api），如 http://localhost:3000/api */
	apiBaseUrl: API_BASE_URL,
	/** 项目仓库 GitHub 地址 */
	repoUrl: `https://github.com/${repo.owner}/${repo.name}`,
	/** 作者 GitHub 主页 */
	ownerUrl: `https://github.com/${repo.owner}`,
	/** 作者 GitHub 用户名（登录页版权署名） */
	ownerName: repo.owner,
	/** 官方文档站（website 应用） */
	docsUrl: DOCS_URL,
	/** 作者博客 */
	blogUrl: BLOG_URL
} as const;

/** 作者名下指定仓库的 GitHub 地址（playground 元信息与演示仓库榜共用）。 */
export function githubUrl(slug: string): string {
	return `https://github.com/${repo.owner}/${slug}`;
}
