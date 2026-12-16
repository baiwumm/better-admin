import type { DictItem, DictType } from '#lib/api-types.js';

import { ApiClientError, fetchApi } from '#lib/api-client.js';
import { getErrorMessage } from '#lib/i18n/index.js';

/** 字典模块 API 层（对齐 React 端 features/dicts/dict-api.ts；无分页，全量数组）。 */

export const DICT_TYPES_QUERY_KEY = ['dict', 'types'] as const;

export const dictItemsQueryKey = (typeCode: string) => ['dict', 'items', typeCode] as const;

export function fetchDictTypes() {
	return fetchApi<DictType[]>('/dict/types');
}

export function fetchDictItems(typeCode: string) {
	return fetchApi<DictItem[]>(`/dict/types/${encodeURIComponent(typeCode)}/items`);
}

export interface DictTypeCreateInput {
	code: string;
	name: string;
	description?: string;
}

export interface DictTypeUpdateInput {
	name: string;
	description?: string;
}

export interface DictItemSaveInput {
	value: string;
	label: string;
	i18nKey?: string;
	sort: number;
	enabled: boolean;
}

export function createDictType(input: DictTypeCreateInput) {
	return fetchApi<DictType>('/dict/types', { method: 'POST', body: input });
}

export function updateDictType(code: string, input: DictTypeUpdateInput) {
	return fetchApi<DictType>(`/dict/types/${encodeURIComponent(code)}`, {
		method: 'PUT',
		body: input
	});
}

export function deleteDictType(code: string) {
	return fetchApi<null>(`/dict/types/${encodeURIComponent(code)}`, { method: 'DELETE' });
}

export function createDictItem(typeCode: string, input: DictItemSaveInput) {
	return fetchApi<DictItem>(`/dict/types/${encodeURIComponent(typeCode)}/items`, {
		method: 'POST',
		body: input
	});
}

export function updateDictItem(id: string, input: DictItemSaveInput) {
	return fetchApi<DictItem>(`/dict/items/${encodeURIComponent(id)}`, {
		method: 'PUT',
		body: input
	});
}

export function deleteDictItem(id: string) {
	return fetchApi<null>(`/dict/items/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function getDictErrorMessage(error: unknown): string {
	const code = error instanceof ApiClientError ? error.code : undefined;

	switch (code) {
		case 'DICT_TYPE_IN_USE':
			return getErrorMessage('errors.dict.typeInUse', '该字典类型下仍有字典项，无法删除');
		case 'DICT_TYPE_CODE_EXISTS':
			return getErrorMessage('errors.dict.typeCodeExists', '字典类型 code 已存在');
		case 'DICT_ITEM_VALUE_EXISTS':
			return getErrorMessage('errors.dict.itemValueExists', '该字典类型下 value 已存在');
		case 'DICT_ITEM_LABEL_EXISTS':
			return getErrorMessage('errors.dict.labelExists', '该字典类型下 label 已存在');
		case 'DICT_TYPE_NOT_FOUND':
			return getErrorMessage('errors.dict.typeNotFound', '字典类型不存在');
		case 'DICT_ITEM_NOT_FOUND':
			return getErrorMessage('errors.dict.itemNotFound', '字典项不存在');
		default:
			return error instanceof Error ? error.message : String(error);
	}
}
