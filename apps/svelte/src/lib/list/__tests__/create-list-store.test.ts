import { describe, expect, it } from 'vitest';

import { createListStore } from '../create-list-store.svelte';

describe('createListStore', () => {
	it('初始状态为 page=1 / pageSize=10 / 空搜索 / 空排序 / 默认筛选', () => {
		const store = createListStore<{ status: string | null; roleId: string | null }>({
			status: null,
			roleId: null
		});

		expect(store.page).toBe(1);
		expect(store.pageSize).toBe(10);
		expect(store.search).toBe('');
		expect(store.sorting).toEqual([]);
		expect(store.filters).toEqual({ status: null, roleId: null });
		expect(store.epoch).toBe(0);
	});

	it('setPage 直接生效', () => {
		const store = createListStore({});

		store.setPage(3);

		expect(store.page).toBe(3);
	});

	it('setPageSize 重置回第 1 页', () => {
		const store = createListStore({});

		store.setPage(5);
		store.setPageSize(20);

		expect(store.pageSize).toBe(20);
		expect(store.page).toBe(1);
	});

	it('setSearch / setFilters / reset 使 epoch 递增', () => {
		const store = createListStore<{ status: string | null }>({ status: null });

		store.setSearch('admin');
		expect(store.epoch).toBe(1);

		store.setFilters({ status: 'active' });
		expect(store.epoch).toBe(2);

		store.reset();
		expect(store.epoch).toBe(3);
	});

	it('setPage / setPageSize / setSorting 不影响 epoch', () => {
		const store = createListStore<{ status: string | null }>({ status: null });

		store.setSearch('admin');
		const epoch = store.epoch;

		store.setPage(3);
		store.setPageSize(20);
		store.setSorting([{ desc: true, id: 'createdAt' }]);

		expect(store.epoch).toBe(epoch);
	});

	it('同值调用幂等：不 bump epoch', () => {
		const store = createListStore<{ status: string | null }>({ status: null });

		store.setSearch('admin');
		const epochAfterFirst = store.epoch;

		store.setSearch('admin');
		expect(store.epoch).toBe(epochAfterFirst);

		store.reset();
		const epochAfterReset = store.epoch;

		store.reset();
		expect(store.epoch).toBe(epochAfterReset);
	});

	it('setSearch / setFilters 均重置回第 1 页', () => {
		const store = createListStore<{ status: string | null }>({ status: null });

		store.setPage(4);
		store.setSearch('admin');

		expect(store.page).toBe(1);
		expect(store.search).toBe('admin');

		store.setPage(4);
		store.setFilters({ status: 'active' });

		expect(store.page).toBe(1);
		expect(store.filters.status).toBe('active');
	});

	it('setFilters 局部合并不覆盖其它筛选字段', () => {
		const store = createListStore<{ status: string | null; roleId: string | null }>({
			status: null,
			roleId: 'r1'
		});

		store.setFilters({ status: 'disabled' });

		expect(store.filters).toEqual({ status: 'disabled', roleId: 'r1' });
	});

	it('setSorting 写入排序状态', () => {
		const store = createListStore({});

		store.setSorting([{ desc: true, id: 'createdAt' }]);

		expect(store.sorting).toEqual([{ desc: true, id: 'createdAt' }]);
	});

	it('reset 全量回到初始态（筛选字段深拷贝，后续修改不污染默认值）', () => {
		const store = createListStore<{ status: string | null; roleId: string | null }>({
			status: null,
			roleId: null
		});

		store.setFilters({ status: 'active', roleId: 'r2' });
		store.setPage(9);
		store.setSearch('x');
		store.reset();

		expect(store.page).toBe(1);
		expect(store.pageSize).toBe(10);
		expect(store.search).toBe('');
		expect(store.filters).toEqual({ status: null, roleId: null });

		store.setFilters({ status: 'disabled' });
		expect(store.filters).toEqual({ status: 'disabled', roleId: null });
	});

	it('不同 store 实例状态互相隔离', () => {
		const storeA = createListStore<{ status: string | null }>({ status: null });
		const storeB = createListStore({ type: 'all' });

		storeA.setPage(2);

		expect(storeA.page).toBe(2);
		expect(storeB.page).toBe(1);
	});
});
