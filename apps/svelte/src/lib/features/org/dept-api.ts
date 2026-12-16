import type { DeptTreeNode } from '#lib/api-types.js';
import { fetchApi } from '#lib/api-client.js';

/**
 * 组织 API 最小子集（M1 用户表单的组织下拉 / 岗位选项所需；
 * 完整组织管理页面属 M2 里程碑）。
 */
export const DEPTS_TREE_QUERY_KEY = ['org', 'depts', 'tree'] as const;

/** GET /org/depts/tree — 全量组织树（同级按 sort 降序） */
export function fetchDeptTree() {
	return fetchApi<DeptTreeNode[]>('/org/depts/tree');
}
