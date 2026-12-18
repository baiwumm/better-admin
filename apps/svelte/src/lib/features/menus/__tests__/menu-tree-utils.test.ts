import { describe, expect, it } from 'vitest';

import type { MenuNode } from '#lib/api-types.js';
import {
	collectSelfAndDescendantIds,
	flattenParentOptions,
	filterMenuTree
} from '../menu-tree-utils';

const tree: MenuNode[] = [
	{
		id: 'root',
		label: '系统管理',
		i18nKey: 'menu.settings',
		icon: 'settings-2',
		to: null,
		parentId: null,
		sort: 1,
		keepAlive: false,
		hideInMenu: false,
		enabled: true,
		defaultOpen: true,
		permissions: '0',
		userPermissions: '9223372036854775807',
		children: [
			{
				id: 'users',
				label: '用户管理',
				i18nKey: 'menu.users',
				icon: 'users',
				to: '/settings/users',
				parentId: 'root',
				sort: 2,
				keepAlive: true,
				hideInMenu: false,
				enabled: true,
				defaultOpen: false,
				permissions: '1',
				userPermissions: '9223372036854775807'
			},
			{
				id: 'dicts',
				label: '字典管理',
				i18nKey: 'menu.dicts',
				icon: 'book-text',
				to: '/settings/dicts',
				parentId: 'root',
				sort: 1,
				keepAlive: true,
				hideInMenu: false,
				enabled: true,
				defaultOpen: false,
				permissions: '1',
				userPermissions: '9223372036854775807'
			}
		]
	},
	{
		id: 'console',
		label: '控制台',
		i18nKey: 'menu.pageTitle.console',
		icon: 'layout-dashboard',
		to: '/',
		parentId: null,
		sort: 0,
		keepAlive: false,
		hideInMenu: false,
		enabled: true,
		defaultOpen: false,
		permissions: '0',
		userPermissions: '9223372036854775807'
	}
];

describe('menu-tree-utils', () => {
	it('filterMenuTree 命中子节点时保留祖先链', () => {
		const filtered = filterMenuTree(tree, '用户');

		expect(filtered).toHaveLength(1);
		expect(filtered[0].id).toBe('root');
		expect(filtered[0].children?.map((child) => child.id)).toEqual(['users']);
	});

	it('filterMenuTree 按路由 / i18nKey 过滤', () => {
		expect(filterMenuTree(tree, '/settings/dicts')[0]?.children?.map((c) => c.id)).toEqual([
			'dicts'
		]);
		expect(filterMenuTree(tree, 'menu.users')[0]?.children?.map((c) => c.id)).toEqual(['users']);
		expect(filterMenuTree(tree, '')).toBe(tree);
	});

	it('collectSelfAndDescendantIds 收集自身与全部后代', () => {
		const ids = collectSelfAndDescendantIds(tree[0]);

		expect([...ids].sort()).toEqual(['dicts', 'root', 'users']);
	});

	it('flattenParentOptions 逐级缩进表达层级', () => {
		const options = flattenParentOptions(tree);

		expect(options[0]).toEqual({ id: 'root', label: '系统管理' });
		expect(options[1].id).toBe('users');
		expect(options[1].label.startsWith('　└ ')).toBe(true);
		expect(options[options.length - 1]).toEqual({ id: 'console', label: '控制台' });
	});
});
