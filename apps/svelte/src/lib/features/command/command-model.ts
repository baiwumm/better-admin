import type { MenuNode } from '#lib/api-types.js';

/**
 * 命令面板菜单检索模型（对齐 React command-menu 的「按顶层分组拍平」算法）：
 * - 顶层目录作为分组标题，多级叶子拍平为「父级 › 页面」，目录本身不生成可选项；
 * - 叶子 searchText 含祖先链与顶层分组名（对齐 React 子串命中祖先分组）；
 * - 额外提供基于菜单 i18nKey 的拼音全拼 / 首字母 keywords 前缀命中（bits-ui Command 口径）。
 */
export interface CommandEntry {
	id: string;
	icon: string;
	label: string;
	trail: string[];
	to: string;
	searchText: string;
	keywords: string[];
}

export interface CommandSection {
	id: string;
	title?: string;
	entries: CommandEntry[];
}

/** 菜单节点 i18nKey → 拼音全拼 / 首字母（与 menu.json 中文标签对应） */
const MENU_KEYWORDS: Record<string, string[]> = {
	'menu.pageTitle.console': ['kongzhitai', 'kzt'],
	'menu.system': ['xitongguanli', 'xtgl'],
	'menu.users': ['yonghuguanli', 'yhgl'],
	'menu.roles': ['jueseguanli', 'jsgl'],
	'menu.permissions': ['quanxianguanli', 'qxgl'],
	'menu.menus': ['caidanguanli', 'cdgl'],
	'menu.dicts': ['zidianguanli', 'zdgl'],
	'menu.logs': ['rizhiguanli', 'rzgl'],
	'menu.org': ['zuzhizhongxin', 'zzzx'],
	'menu.depts': ['zuzhiguanli', 'zzgl'],
	'menu.posts': ['gangweiguanli', 'gwgl'],
	'menu.directory': ['renyuantongxunlu', 'rytxl'],
	'menu.notices': ['gonggaoguanli', 'gggl'],
	'menu.org-chart': ['jiagoutupu', 'jgtp'],
	'menu.exception': ['yichangye', 'ycy'],
	'menu.playground': ['yanshichang', 'ysc'],
	'menu.playground.codeBlock': ['daimakuai', 'dmk'],
	'menu.playground.countTo': ['shuzidonghua', 'szdh'],
	'menu.playground.numberFlow': ['numberflow'],
	'menu.playground.animatedCounter': ['animatedcounter'],
	'menu.playground.aiKit': ['aikit'],
	'menu.playground.fluidOrb': ['fluidorb'],
	'menu.playground.gridReveal': ['gridreveal'],
	'menu.playground.matrixOrb': ['matrixorb'],
	'menu.playground.githubActivity': ['githubactivity'],
	'menu.playground.themeSwitchAnimation': ['zhutiqiehuandonghua', 'ztqhdh'],
	'menu.playground.loaders': ['jiazaidonghua', 'jzdh'],
	'menu.playground.okrTree': ['zuzhijiagoushu', 'zzjgs']
};

function ownKeywords(node: MenuNode): string[] {
	return node.i18nKey ? (MENU_KEYWORDS[node.i18nKey] ?? []) : [];
}

export function collectMenuSections(
	tree: MenuNode[],
	translate: (key: string) => string
): CommandSection[] {
	const sections: CommandSection[] = [];

	const labelOf = (node: MenuNode) => (node.i18nKey ? translate(node.i18nKey) : node.label);

	const walk = (
		nodes: MenuNode[],
		trail: string[],
		rootTitle: string,
		keywords: string[],
		out: CommandEntry[]
	) => {
		for (const node of nodes) {
			const label = labelOf(node);
			const nextKeywords = [...new Set([...keywords, ...ownKeywords(node)])];

			if (node.children?.length) {
				walk(node.children, [...trail, label], rootTitle, nextKeywords, out);
				continue;
			}

			if (!node.to) continue;

			out.push({
				id: node.id,
				icon: node.icon,
				label,
				trail,
				to: node.to,
				searchText: `${[...trail, label].join(' ')} ${rootTitle}`.toLowerCase().trim(),
				keywords: nextKeywords
			});
		}
	};

	for (const node of tree) {
		const label = labelOf(node);

		if (node.children?.length) {
			const entries: CommandEntry[] = [];

			walk(node.children, [], label, ownKeywords(node), entries);

			if (entries.length > 0) sections.push({ id: node.id, title: label, entries });
		} else if (node.to) {
			sections.push({
				id: node.id,
				entries: [
					{
						id: node.id,
						icon: node.icon,
						label,
						trail: [],
						to: node.to,
						searchText: label.toLowerCase(),
						keywords: ownKeywords(node)
					}
				]
			});
		}
	}

	return sections;
}

export function matchesCommandQuery(text: string, keywords: string[], query: string): boolean {
	const normalized = query.trim().toLowerCase();

	if (!normalized) return true;

	if (text.toLowerCase().includes(normalized)) return true;

	return keywords.some((keyword) => keyword.toLowerCase().startsWith(normalized));
}

export function filterMenuSections(sections: CommandSection[], query: string): CommandSection[] {
	const normalized = query.trim();

	if (!normalized) return sections;

	return sections
		.map((section) => ({
			...section,
			entries: section.entries.filter((entry) =>
				matchesCommandQuery(entry.searchText, entry.keywords, normalized)
			)
		}))
		.filter((section) => section.entries.length > 0);
}
