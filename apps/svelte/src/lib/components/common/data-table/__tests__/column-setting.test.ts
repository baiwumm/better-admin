import { describe, expect, it } from 'vitest';
import {
	buildColumnSettingKey,
	mergeColumnOrder,
	parseColumnSetting,
	readColumnSetting,
	restoreColumnOrder,
	writeColumnSetting
} from '../column-setting.js';

describe('column-setting 持久化纯函数', () => {
	it('key 拼接为 column-setting:{userId}:{routePath}', () => {
		expect(buildColumnSettingKey('u1', '/settings/users')).toBe(
			'column-setting:u1:/settings/users'
		);
	});

	it('parse 非法输入回退空设置', () => {
		expect(parseColumnSetting(null)).toEqual({ hidden: [], order: [] });
		expect(parseColumnSetting('{oops')).toEqual({ hidden: [], order: [] });
		expect(parseColumnSetting('{"hidden":"a","order":[]}')).toEqual({ hidden: [], order: [] });
		expect(parseColumnSetting('[1,2]')).toEqual({ hidden: [], order: [] });
	});

	it('parse 兼容 v1 字符串数组', () => {
		expect(parseColumnSetting('["status","gender"]')).toEqual({
			hidden: ['status', 'gender'],
			order: []
		});
	});

	it('parse 解析 v2 对象', () => {
		expect(parseColumnSetting('{"hidden":["status"],"order":["name","status"]}')).toEqual({
			hidden: ['status'],
			order: ['name', 'status']
		});
	});

	it('read/write 往返并在默认时移除 key', () => {
		const storage = new Map<string, string>();
		const originalWindow = globalThis.window;

		Object.defineProperty(globalThis, 'window', {
			value: {
				localStorage: {
					getItem: (key: string) => storage.get(key) ?? null,
					setItem: (key: string, value: string) => storage.set(key, value),
					removeItem: (key: string) => {
						storage.delete(key);
					}
				}
			},
			configurable: true
		});

		const key = buildColumnSettingKey('u1', '/settings/users');

		writeColumnSetting(key, { hidden: ['status'], order: ['username', 'status'] }, false);
		expect(readColumnSetting(key)).toEqual({ hidden: ['status'], order: ['username', 'status'] });

		writeColumnSetting(key, { hidden: [], order: [] }, true);
		expect(storage.has(key)).toBe(false);
		expect(readColumnSetting(key)).toEqual({ hidden: [], order: [] });

		if (originalWindow === undefined) {
			Reflect.deleteProperty(globalThis, 'window');
		} else {
			Object.defineProperty(globalThis, 'window', { value: originalWindow, configurable: true });
		}
	});

	it('restoreColumnOrder 过滤已删除列并追加新增列', () => {
		expect(restoreColumnOrder(['status', 'gone', 'user'], ['user', 'username', 'status'])).toEqual([
			'status',
			'user',
			'username'
		]);
	});

	it('restoreColumnOrder 空顺序保持默认', () => {
		expect(restoreColumnOrder([], ['a', 'b'])).toEqual(['a', 'b']);
	});

	it('mergeColumnOrder 固定列保持原位，可隐藏列按面板顺序填入槽位', () => {
		const allIds = ['select', 'user', 'username', 'status', 'actions'];
		const hideable = new Set(['user', 'username', 'status']);

		expect(
			mergeColumnOrder(allIds, ['status', 'user', 'username'], (id) => hideable.has(id))
		).toEqual(['select', 'status', 'user', 'username', 'actions']);
	});
});
