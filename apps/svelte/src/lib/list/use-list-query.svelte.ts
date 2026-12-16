import { createQuery, keepPreviousData } from '@tanstack/svelte-query';
import { fromStore, toStore } from 'svelte/store';

import type { ApiListEnvelope, ListQueryParams } from '#lib/api-types.js';
import { fetchApiList } from '#lib/api-client.js';
import type { ListStore } from '#lib/list/create-list-store.svelte.js';

/**
 * 列表页通用装配（对齐 React 端 hooks/use-list-query.ts 语义）：
 * 从列表 store 读取分页/搜索/排序/筛选，组装请求参数与 queryKey，
 * 经 TanStack Query 发起服务端分页请求。
 *
 * queryKey 硬约定：epoch 必须在 prefix 之后、其余字段之前；
 * 同时包含全部影响列表结果的字段，任一字段变化 → key 变化 → 自动重新请求。
 */
export function buildListQueryKey<TFilters extends Record<string, unknown>>(options: {
	queryKeyPrefix: readonly unknown[];
	epoch: number;
	page: number;
	pageSize: number;
	search: string;
	sortField: string;
	sortOrder: string;
	filters: TFilters;
	extraParams?: ListQueryParams | null;
}): readonly unknown[] {
	return [
		...options.queryKeyPrefix,
		'list',
		options.epoch,
		options.page,
		options.pageSize,
		options.search,
		options.sortField,
		options.sortOrder,
		options.filters,
		options.extraParams ?? null
	];
}

/**
 * 搜索提交分支（独立导出便于测试）：
 * 输入与已生效条件相同 → refetch 刷新当前列表；不同 → setSearch 正常提交。
 */
export function submitListSearch<Filters extends Record<string, unknown>>(
	store: ListStore<Filters>,
	refetch: () => void,
	input: string
): void {
	if (store.search === input) {
		refetch();

		return;
	}

	store.setSearch(input);
}

export interface UseListQueryOptions<Filters extends Record<string, unknown>> {
	store: ListStore<Filters>;
	queryKeyPrefix: readonly unknown[];
	path: string;
	searchParam?: string;
	buildFilters?: (filters: Filters) => ListQueryParams;
	extraParams?: ListQueryParams;
}

export function useListQuery<TData, Filters extends Record<string, unknown>>(
	options: UseListQueryOptions<Filters>
) {
	const {
		store,
		queryKeyPrefix,
		path,
		searchParam = 'search',
		buildFilters,
		extraParams
	} = options;

	const optionsStore = toStore(() => {
		const sorting = store.sorting;
		const sortField = sorting[0]?.id ?? '';
		const sortOrder = sorting[0] ? (sorting[0].desc ? 'desc' : 'asc') : '';
		const filterParams = buildFilters ? buildFilters(store.filters) : {};
		const params: ListQueryParams = {
			page: store.page,
			pageSize: store.pageSize,
			...(store.search ? { [searchParam]: store.search } : {}),
			...(sortField ? { sort: sortField, order: sortOrder } : {}),
			...filterParams,
			...extraParams
		};

		return {
			queryKey: buildListQueryKey({
				queryKeyPrefix,
				epoch: store.epoch,
				page: store.page,
				pageSize: store.pageSize,
				search: store.search,
				sortField,
				sortOrder,
				filters: store.filters,
				extraParams: extraParams ?? null
			}),
			queryFn: ({ signal }: { signal?: AbortSignal }) =>
				fetchApiList<TData>(path, params, { signal }),
			placeholderData: keepPreviousData
		};
	});

	const queryStore = createQuery(optionsStore);
	const result = fromStore(queryStore);

	const submitSearch = (input: string) => {
		submitListSearch(store, () => void result.current.refetch(), input);
	};

	return {
		get data(): TData[] {
			return result.current.data?.data ?? [];
		},
		get pagination() {
			return (
				result.current.data?.pagination ?? { page: store.page, pageSize: store.pageSize, total: 0 }
			);
		},
		get isLoading() {
			return result.current.isLoading;
		},
		get isFetching() {
			return result.current.isFetching;
		},
		get isError() {
			return result.current.isError;
		},
		get error() {
			return result.current.error;
		},
		refetch: () => result.current.refetch(),
		submitSearch
	};
}

export type ListQueryResult<TData> = ReturnType<
	typeof useListQuery<TData, Record<string, unknown>>
>;
export type { ApiListEnvelope };
