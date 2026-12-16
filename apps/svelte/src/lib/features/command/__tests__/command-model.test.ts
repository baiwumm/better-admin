import { describe, expect, it } from 'vitest';
import type { MenuNode } from '#lib/api-types.js';
import {
	collectMenuSections,
	filterMenuSections,
	matchesCommandQuery,
	type CommandSection
} from '../command-model.js';

function node(partial: Partial<MenuNode> & Pick<MenuNode, 'id' | 'label'>): MenuNode {
	return {
		icon: 'house',
		sort: 0,
		keepAlive: false,
		hideInMenu: false,
		enabled: true,
		defaultOpen: false,
		permissions: '0',
		...partial
	};
}

const translate = (key: string) =>
	key === 'menu.users' ? '用户管理' : key === 'menu.system' ? '系统管理' : key;

const tree: MenuNode[] = [
	node({
		id: 'console',
		label: '控制台',
		i18nKey: 'menu.pageTitle.console',
		to: '/'
	}),
	node({
		id: 'system',
		label: '系统管理',
		i18nKey: 'menu.system',
		children: [
			node({ id: 'users', label: '用户管理', i18nKey: 'menu.users', to: '/settings/users' }),
			node({
				id: 'exception',
				label: '异常页',
				children: [
					node({
						id: '403',
						label: '403',
						to: '/exception/403'
					})
				]
			})
		]
	})
];

describe('collectMenuSections', () => {
	it('顶层叶子成独立无标题分组，多级叶子按顶层目录分组拍平并带祖先链', () => {
		const sections = collectMenuSections(tree, translate);

		expect(sections.map((section) => section.id)).toEqual(['console', 'system']);
		expect(sections[0]).toMatchObject({ entries: [{ to: '/', trail: [] }] });
		const [users, forbidden] = sections[1].entries;

		expect(users).toMatchObject({
			to: '/settings/users',
			label: '用户管理',
			trail: [],
			searchText: '用户管理 系统管理'
		});
		expect(users.keywords).toEqual(expect.arrayContaining(['xitongguanli', 'yonghuguanli']));
		expect(forbidden).toMatchObject({
			to: '/exception/403',
			trail: ['异常页'],
			searchText: '异常页 403 系统管理'
		});
	});

	it('跳过无路由叶子与空目录分组', () => {
		const sections = collectMenuSections(
			[
				node({ id: 'empty', label: '空目录', children: [] }),
				node({
					id: 'dir',
					label: '目录',
					children: [node({ id: 'no-to', label: '无路由' })]
				})
			],
			translate
		);

		expect(sections).toEqual([]);
	});
});

describe('matchesCommandQuery', () => {
	const entry = { text: '用户管理 系统管理', keywords: ['yonghuguanli', 'yhgl'] };

	it('空查询全部命中', () => {
		expect(matchesCommandQuery(entry.text, entry.keywords, '   ')).toBe(true);
	});

	it('中文子串命中', () => {
		expect(matchesCommandQuery(entry.text, entry.keywords, '用户')).toBe(true);
	});

	it('拼音全拼与首字母前缀命中', () => {
		expect(matchesCommandQuery(entry.text, entry.keywords, 'yonghu')).toBe(true);
		expect(matchesCommandQuery(entry.text, entry.keywords, 'YHGL')).toBe(true);
	});

	it('不匹配时返回 false', () => {
		expect(matchesCommandQuery(entry.text, entry.keywords, 'zidianguanli')).toBe(false);
	});
});

describe('filterMenuSections', () => {
	const sections: CommandSection[] = collectMenuSections(tree, translate);

	it('空查询原样返回', () => {
		expect(filterMenuSections(sections, '  ')).toBe(sections);
	});

	it('按查询过滤条目并丢弃空分组', () => {
		const filtered = filterMenuSections(sections, '用户');

		expect(filtered).toHaveLength(1);
		expect(filtered[0].id).toBe('system');
		expect(filtered[0].entries.map((entry) => entry.to)).toEqual(['/settings/users']);
	});
});
