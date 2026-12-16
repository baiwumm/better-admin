import { describe, expect, it, vi } from 'vitest';

import { createListStore } from '../create-list-store.svelte';
import { buildListQueryKey, submitListSearch } from '../use-list-query.svelte';

const PREFIX = ['roles'] as const;

function buildKey(overrides?: Partial<Parameters<typeof buildListQueryKey>[0]>) {
	return buildListQueryKey({
		queryKeyPrefix: PREFIX,
		epoch: 0,
		page: 1,
		pageSize: 10,
		search: '',
		sortField: '',
		sortOrder: '',
		filters: { status: null },
		extraParams: null,
		...overrides
	});
}

describe('buildListQueryKey', () => {
	it('不同 epoch 的 queryKey 互不相同（条件重构后无缓存可回放）', () => {
		const epoch0 = buildKey({ epoch: 0 });
		const epoch1 = buildKey({ epoch: 1 });

		expect(epoch0).not.toEqual(epoch1);
		expect(epoch0.slice(0, 3)).toEqual(['roles', 'list', 0]);
	});

	it('同 epoch 内翻页 / 排序按字段组合区分 key', () => {
		const base = buildKey({ epoch: 1 });

		expect(buildKey({ epoch: 1, page: 2 })).not.toEqual(base);
		expect(buildKey({ epoch: 1, sortField: 'createdAt', sortOrder: 'desc' })).not.toEqual(base);
		expect(buildKey({ epoch: 2, page: 2 })).not.toEqual(buildKey({ epoch: 1, page: 2 }));
	});
});

describe('submitListSearch', () => {
	it('输入与已生效条件相同 → refetch 刷新当前列表', () => {
		const store = createListStore<{ status: string | null }>({ status: null });
		const refetch = vi.fn();

		store.setSearch('admin');
		const epoch = store.epoch;

		submitListSearch(store, refetch, 'admin');

		expect(refetch).toHaveBeenCalledTimes(1);
		expect(store.epoch).toBe(epoch);
	});

	it('输入与已生效条件不同 → setSearch 正常提交（epoch+1、回第 1 页）', () => {
		const store = createListStore<{ status: string | null }>({ status: null });
		const refetch = vi.fn();

		store.setPage(3);
		submitListSearch(store, refetch, 'new-key');

		expect(refetch).not.toHaveBeenCalled();
		expect(store.search).toBe('new-key');
		expect(store.page).toBe(1);
		expect(store.epoch).toBe(1);
	});
});
