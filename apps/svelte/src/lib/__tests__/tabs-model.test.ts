import { describe, expect, it } from 'vitest';
import {
	closeAllTabPaths,
	closeLeftTabPaths,
	closeOtherTabPaths,
	closeRightTabPaths,
	closeTabPaths,
	ensureHomeTab,
	HOME_TAB_PATH,
	MAX_OPEN_TABS,
	moveTabPath,
	parseStoredTabs,
	pruneTabPaths,
	withOpenedPath
} from '../tabs-model.js';

describe('withOpenedPath', () => {
	it('新路径追加到末尾', () => {
		expect(withOpenedPath(['/a'], '/b', '/a')).toEqual(['/a', '/b']);
	});

	it('已存在去重不改序', () => {
		expect(withOpenedPath(['/', '/a', '/b'], '/a', '/a')).toEqual(['/', '/a', '/b']);
	});

	it('超上限淘汰最早的可关闭且非当前、非目标项', () => {
		const paths = ['/', ...Array.from({ length: MAX_OPEN_TABS - 1 }, (_, i) => `/p/${i + 1}`)];
		const next = withOpenedPath(paths, '/new', '/p/1');

		expect(next).toHaveLength(MAX_OPEN_TABS);
		expect(next).toContain('/new');
		expect(next).toContain('/p/1');
		expect(next).not.toContain('/p/2');
		expect(next[0]).toBe(HOME_TAB_PATH);
	});

	it('无可淘汰项时不强制缩减', () => {
		expect(withOpenedPath(['/'], '/new', '/')).toEqual(['/', '/new']);
	});
});

describe('closeTabPaths', () => {
	it('关闭当前页优先回退原右侧第一位幸存者', () => {
		expect(closeTabPaths(['/', '/a', '/b', '/c'], '/b', '/b')).toEqual({
			paths: ['/', '/a', '/c'],
			redirect: '/c'
		});
	});

	it('无右侧幸存者回退左侧最后一位', () => {
		expect(closeTabPaths(['/', '/a', '/b'], '/b', '/b')).toEqual({
			paths: ['/', '/a'],
			redirect: '/a'
		});
	});

	it('仅剩固定标签回退固定首页', () => {
		expect(closeTabPaths(['/', '/a'], '/a', '/a').redirect).toBe('/');
	});

	it('关闭非当前页不导航', () => {
		expect(closeTabPaths(['/', '/a', '/b'], '/b', '/a')).toEqual({
			paths: ['/', '/a'],
			redirect: null
		});
	});

	it('固定标签不可关闭', () => {
		expect(closeTabPaths(['/', '/a'], '/', '/')).toEqual({
			paths: ['/', '/a'],
			redirect: null
		});
	});

	it('目标不存在返回原数组引用', () => {
		const paths = ['/', '/a'];

		expect(closeTabPaths(paths, '/missing', '/a').paths).toBe(paths);
	});
});

describe('closeOtherTabPaths', () => {
	it('仅保留固定标签与锚点', () => {
		expect(closeOtherTabPaths(['/', '/a', '/b', '/c'], '/b', '/a')).toEqual({
			paths: ['/', '/b'],
			redirect: '/b'
		});
	});

	it('锚点不存在不做变更', () => {
		const paths = ['/', '/a'];

		expect(closeOtherTabPaths(paths, '/missing', '/a').paths).toBe(paths);
	});
});

describe('closeLeftTabPaths', () => {
	it('移除锚点左侧可关闭标签', () => {
		expect(closeLeftTabPaths(['/', '/a', '/b', '/c'], '/c', '/a')).toEqual({
			paths: ['/', '/c'],
			redirect: '/c'
		});
	});

	it('左侧仅剩固定标签时不可用', () => {
		const paths = ['/', '/a', '/b'];

		expect(closeLeftTabPaths(paths, '/a', '/a')).toEqual({ paths, redirect: null });
	});

	it('锚点是首位时不可用', () => {
		const paths = ['/', '/a'];

		expect(closeLeftTabPaths(paths, '/', '/a').paths).toBe(paths);
	});
});

describe('closeRightTabPaths', () => {
	it('移除锚点右侧可关闭标签', () => {
		expect(closeRightTabPaths(['/', '/a', '/b', '/c'], '/a', '/c')).toEqual({
			paths: ['/', '/a'],
			redirect: '/a'
		});
	});

	it('锚点是最后一位时不可用', () => {
		const paths = ['/', '/a', '/b'];

		expect(closeRightTabPaths(paths, '/b', '/b')).toEqual({ paths, redirect: null });
	});
});

describe('closeAllTabPaths', () => {
	it('仅保留固定标签；当前页被关回退首页', () => {
		expect(closeAllTabPaths(['/', '/a', '/b'], '/b')).toEqual({
			paths: ['/'],
			redirect: '/'
		});
	});

	it('当前已在固定标签不导航', () => {
		expect(closeAllTabPaths(['/', '/a'], '/')).toEqual({ paths: ['/'], redirect: null });
	});
});

describe('pruneTabPaths', () => {
	it('移除不可达标签并保留固定标签', () => {
		expect(pruneTabPaths(['/', '/a', '/b'], new Set(['/', '/a']))).toEqual(['/', '/a']);
	});

	it('无变更返回原引用', () => {
		const paths = ['/', '/a'];

		expect(pruneTabPaths(paths, new Set(['/', '/a']))).toBe(paths);
	});

	it('命中 allowPrefixes 的登录可达标签不清理', () => {
		expect(
			pruneTabPaths(['/', '/org/notices/n1', '/b'], new Set(['/']), ['/org/notices/'])
		).toEqual(['/', '/org/notices/n1']);
	});

	it('未命中前缀且不在可达集合的仍清理', () => {
		expect(pruneTabPaths(['/', '/org/notices-x', '/b'], new Set(['/']), ['/org/notices/'])).toEqual(
			['/']
		);
	});

	it('不传 allowPrefixes 时与原签名一致', () => {
		expect(pruneTabPaths(['/', '/a', '/org/notices/n1'], new Set(['/', '/a']))).toEqual([
			'/',
			'/a'
		]);
	});
});

describe('ensureHomeTab', () => {
	it('缺失控制台时插入首位', () => {
		expect(ensureHomeTab(['/a', '/b'])).toEqual(['/', '/a', '/b']);
	});

	it('已存在不重复添加且返回原引用', () => {
		const paths = ['/', '/a'];

		expect(ensureHomeTab(paths)).toBe(paths);
	});
});

describe('moveTabPath', () => {
	it('向左移动', () => {
		expect(moveTabPath(['/', '/a', '/b', '/c'], '/c', 1)).toEqual(['/', '/c', '/a', '/b']);
	});

	it('向右移动', () => {
		expect(moveTabPath(['/', '/a', '/b', '/c'], '/a', 3)).toEqual(['/', '/b', '/c', '/a']);
	});

	it('目标下标 0 clamp 到 1', () => {
		expect(moveTabPath(['/', '/a', '/b'], '/b', 0)).toEqual(['/', '/b', '/a']);
	});

	it('目标下标超界 clamp 到末尾', () => {
		expect(moveTabPath(['/', '/a', '/b'], '/a', 99)).toEqual(['/', '/b', '/a']);
	});

	it('固定标签不可移动', () => {
		const paths = ['/', '/a'];

		expect(moveTabPath(paths, '/', 2)).toBe(paths);
	});

	it('目标不存在', () => {
		const paths = ['/', '/a'];

		expect(moveTabPath(paths, '/missing', 1)).toBe(paths);
	});

	it('位置无变化', () => {
		const paths = ['/', '/a'];

		expect(moveTabPath(paths, '/a', 1)).toBe(paths);
	});
});

describe('parseStoredTabs', () => {
	it('合法 JSON 保证控制台在首位', () => {
		expect(parseStoredTabs('{"paths":["/a","/b"],"meta":{}}').paths).toEqual(['/', '/a', '/b']);
	});

	it('解析元数据快照并剔除非法项', () => {
		const result = parseStoredTabs(
			JSON.stringify({
				paths: ['/a', '/x', '/y'],
				meta: {
					'/a': { title: '用户管理', icon: 'users' },
					'/x': { title: 123 },
					'/y': 'oops'
				}
			})
		);

		expect(result.meta).toEqual({ '/a': { title: '用户管理', icon: 'users' } });
	});

	it('旧版纯数组结构整体拒绝', () => {
		expect(parseStoredTabs('["/a","a/b","/a",42,{"meta":"bad"}]')).toEqual({
			paths: [],
			meta: {}
		});
	});

	it('meta 非对象忽略', () => {
		expect(parseStoredTabs('{"paths":["/a"],"meta":"nope"}')).toEqual({
			paths: ['/', '/a'],
			meta: {}
		});
	});

	it('非法 JSON 返回空', () => {
		expect(parseStoredTabs('{oops').paths).toEqual([]);
	});

	it('空输入返回空', () => {
		expect(parseStoredTabs(null)).toEqual({ paths: [], meta: {} });
	});
});
