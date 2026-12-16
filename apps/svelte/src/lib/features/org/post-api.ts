import type { ListQueryParams, Post } from '#lib/api-types.js';
import { fetchApiList } from '#lib/api-client.js';

/**
 * 岗位 API 最小子集（M1 用户表单的岗位多选 / 主岗所需；
 * 完整岗位管理页面属 M2 里程碑）。
 */
export interface PostListParams extends ListQueryParams {
	deptId?: string;
	keyword?: string;
	category?: string;
	status?: string;
	sort?: string;
	order?: 'asc' | 'desc';
}

/** GET /org/posts — 岗位列表（分页） */
export function fetchPosts(params: PostListParams = {}) {
	return fetchApiList<Post>('/org/posts', params);
}
