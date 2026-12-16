import type { DirectoryEntry, ListQueryParams } from '#lib/api-types.js';
import { fetchApiList } from '#lib/api-client.js';

/**
 * 人员通讯录 API 层（对齐 React 端 features/org/directory-api.ts，契约 v1.6.0 阶段 2）。
 *
 * - 全员视图实时联查（users × depts × user_posts × posts）；
 * - deptId 筛选含所选组织的全部下级组织人员；
 * - employmentStatus 缺省 employed（离职人员默认不展示，可显式传 resigned / all）。
 */
/** 通讯录列表查询前缀（useListQuery 会追加 'list' 段；失效按此前缀匹配） */
export const DIRECTORY_QUERY_KEY = ['org', 'directory'] as const;

/** 通讯录查询参数 */
export interface DirectoryListParams extends ListQueryParams {
	deptId?: string;
	keyword?: string;
	employmentStatus?: 'employed' | 'resigned' | 'all';
	sort?: string;
	order?: 'asc' | 'desc';
}

/** GET /org/directory — 人员通讯录（分页） */
export function fetchDirectory(params: DirectoryListParams = {}) {
	return fetchApiList<DirectoryEntry>('/org/directory', params);
}
