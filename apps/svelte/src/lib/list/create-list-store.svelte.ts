import type { SortingState } from '@tanstack/svelte-table';

/**
 * 列表页状态统一工厂（对齐 React 端 hooks/create-list-store.ts 语义）：
 * 分页 / 搜索 / 排序 / 筛选 收敛到一个 rune store，避免每个 feature 手写重复代码。
 *
 * epoch：条件代际号，搜索提交 / 筛选变更 / 重置时 +1，翻页 / pageSize / 排序不变；
 * 纳入 queryKey 后，条件重构必然产生全新 key（无缓存可回放），
 * 由 keepPreviousData 保住旧条件结果直到新数据返回。
 */
export interface ListStore<Filters extends Record<string, unknown>> {
	readonly page: number;
	readonly pageSize: number;
	readonly epoch: number;
	readonly search: string;
	readonly sorting: SortingState;
	readonly filters: Filters;
	setPage: (page: number) => void;
	setPageSize: (pageSize: number) => void;
	setSearch: (search: string) => void;
	setSorting: (sorting: SortingState) => void;
	setFilters: (patch: Partial<Filters>) => void;
	reset: () => void;
}

export function createListStore<Filters extends Record<string, unknown>>(
	defaultFilters: Filters
): ListStore<Filters> {
	let page = $state(1);
	let pageSize = $state(10);
	let epoch = $state(0);
	let search = $state('');
	let sorting = $state<SortingState>([]);
	let filters = $state<Filters>({ ...defaultFilters });

	return {
		get page() {
			return page;
		},
		get pageSize() {
			return pageSize;
		},
		get epoch() {
			return epoch;
		},
		get search() {
			return search;
		},
		get sorting() {
			return sorting;
		},
		get filters() {
			return filters;
		},
		setPage: (next) => {
			page = next;
		},
		setPageSize: (next) => {
			pageSize = next;
			page = 1;
		},
		setSearch: (next) => {
			if (search === next) return;

			search = next;
			page = 1;
			epoch += 1;
		},
		setSorting: (next) => {
			sorting = next;
		},
		setFilters: (patch) => {
			const changed = (Object.keys(patch) as (keyof Filters)[]).some(
				(key) => !Object.is(filters[key], patch[key])
			);

			if (!changed) return;

			filters = { ...filters, ...patch };
			page = 1;
			epoch += 1;
		},
		reset: () => {
			const nextFilters = { ...defaultFilters };

			if (
				page === 1 &&
				pageSize === 10 &&
				search === '' &&
				sorting.length === 0 &&
				JSON.stringify(filters) === JSON.stringify(nextFilters)
			) {
				return;
			}

			page = 1;
			pageSize = 10;
			search = '';
			sorting = [];
			filters = nextFilters;
			epoch += 1;
		}
	};
}
