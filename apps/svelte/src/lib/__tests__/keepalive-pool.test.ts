import { describe, expect, it, vi } from 'vitest';
import {
	commitNavigation,
	makePoolEntry,
	MAX_POOL_SIZE,
	reconcileWithTabs,
	registerDisplayed,
	type PoolEntry
} from '../keepalive-pool.js';

const KEEP = new Set(['/keep/a', '/keep/b']);
const OPEN_ALL = new Set(['/keep/a', '/keep/b', '/next']);

describe('MAX_POOL_SIZE', () => {
	it('与多标签页上限对齐为 16', () => {
		expect(MAX_POOL_SIZE).toBe(16);
	});
});

describe('makePoolEntry', () => {
	it('keepAlive 命中为 permanent', () => {
		expect(makePoolEntry('/keep/a', KEEP)).toEqual({ path: '/keep/a', permanent: true });
	});

	it('未命中为 transient', () => {
		expect(makePoolEntry('/plain', KEEP)).toEqual({ path: '/plain', permanent: false });
	});
});

describe('registerDisplayed', () => {
	it('空池登记呈现路径', () => {
		expect(registerDisplayed([], '/keep/a', '/keep/a', KEEP)).toEqual([
			{ path: '/keep/a', permanent: true }
		]);
	});

	it('已在池中不重复追加且不转正', () => {
		const pool: PoolEntry[] = [
			{ path: '/keep/a', permanent: false },
			{ path: '/b', permanent: false }
		];

		expect(registerDisplayed(pool, '/keep/a', '/keep/a', KEEP)).toEqual(pool);
	});

	it('满池登记新路径优先淘汰最早的 transient', () => {
		const pool: PoolEntry[] = Array.from({ length: MAX_POOL_SIZE }, (_, i) => ({
			path: `/p/${i}`,
			permanent: false
		}));
		const next = registerDisplayed(pool, '/new', '/new', KEEP);

		expect(next).toHaveLength(MAX_POOL_SIZE);
		expect(next.some((entry) => entry.path === '/p/0')).toBe(false);
		expect(next[next.length - 1]?.path).toBe('/new');
	});

	it('transient 不足时在 permanent 间淘汰', () => {
		const pool: PoolEntry[] = Array.from({ length: MAX_POOL_SIZE }, (_, i) => ({
			path: `/keep/${i}`,
			permanent: true
		}));
		const keepAll = new Set([...pool.map((entry) => entry.path), '/keep/new']);
		const next = registerDisplayed(pool, '/keep/new', '/keep/new', keepAll);

		expect(next).toHaveLength(MAX_POOL_SIZE);
		expect(next.some((entry) => entry.path === '/keep/new')).toBe(true);
		expect(next.some((entry) => entry.path === '/keep/0')).toBe(false);
	});

	it('淘汰 permanent 时 console.warn 一次', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

		try {
			const pool: PoolEntry[] = Array.from({ length: MAX_POOL_SIZE }, (_, i) => ({
				path: `/keep/${i}`,
				permanent: true
			}));
			const keepAll = new Set([...pool.map((entry) => entry.path), '/keep/new']);

			registerDisplayed(pool, '/keep/new', '/keep/new', keepAll);

			expect(warn).toHaveBeenCalledTimes(1);
		} finally {
			warn.mockRestore();
		}
	});

	it('无实质变更返回原引用', () => {
		const pool: PoolEntry[] = [
			{ path: '/a', permanent: false },
			{ path: '/b', permanent: false }
		];

		expect(registerDisplayed(pool, '/a', '/a', KEEP)).toBe(pool);
	});
});

describe('commitNavigation', () => {
	it('清理 transient 与已关闭 permanent，仅保留未关闭 permanent 与目标页', () => {
		const pool: PoolEntry[] = [
			{ path: '/keep/a', permanent: true },
			{ path: '/keep/b', permanent: true },
			{ path: '/t/1', permanent: false },
			{ path: '/t/2', permanent: false },
			{ path: '/next', permanent: false }
		];

		expect(commitNavigation(pool, '/next', KEEP, new Set(['/keep/a', '/next']))).toEqual([
			{ path: '/keep/a', permanent: true },
			{ path: '/next', permanent: false }
		]);
	});

	it('目标页缺失时补入且 permanent 判定正确', () => {
		const pool: PoolEntry[] = [{ path: '/keep/a', permanent: true }];

		expect(commitNavigation(pool, '/keep/b', KEEP, OPEN_ALL)).toEqual([
			{ path: '/keep/a', permanent: true },
			{ path: '/keep/b', permanent: true }
		]);
	});

	it('无变更返回原引用', () => {
		const pool: PoolEntry[] = [
			{ path: '/keep/a', permanent: true },
			{ path: '/next', permanent: false }
		];

		expect(commitNavigation(pool, '/next', KEEP, OPEN_ALL)).toBe(pool);
	});
});

describe('reconcileWithTabs', () => {
	it('清除已关闭且非呈现中的 permanent', () => {
		const pool: PoolEntry[] = [
			{ path: '/keep/a', permanent: true },
			{ path: '/keep/b', permanent: true }
		];

		expect(reconcileWithTabs(pool, new Set(['/keep/a']), '/keep/a', KEEP)).toEqual([
			{ path: '/keep/a', permanent: true }
		]);
	});

	it('已关闭但正在呈现的条目保留', () => {
		const pool: PoolEntry[] = [{ path: '/keep/b', permanent: true }];

		expect(reconcileWithTabs(pool, new Set(), '/keep/b', KEEP)).toBe(pool);
	});

	it('已打开的 keepAlive transient 转正', () => {
		const pool: PoolEntry[] = [{ path: '/keep/b', permanent: false }];

		expect(reconcileWithTabs(pool, new Set(['/keep/b']), '/other', KEEP)).toEqual([
			{ path: '/keep/b', permanent: true }
		]);
	});

	it('呈现中的 keepAlive transient 也转正', () => {
		const pool: PoolEntry[] = [{ path: '/keep/a', permanent: false }];

		expect(reconcileWithTabs(pool, new Set(['/keep/a']), '/keep/a', KEEP)).toEqual([
			{ path: '/keep/a', permanent: true }
		]);
	});

	it('非 keepAlive 的 opened 条目不转正', () => {
		const pool: PoolEntry[] = [{ path: '/plain', permanent: false }];

		expect(reconcileWithTabs(pool, new Set(['/plain']), '/other', KEEP)).toBe(pool);
	});

	it('无变更返回原引用', () => {
		const pool: PoolEntry[] = [{ path: '/keep/a', permanent: true }];

		expect(reconcileWithTabs(pool, OPEN_ALL, '/keep/a', KEEP)).toBe(pool);
	});
});
