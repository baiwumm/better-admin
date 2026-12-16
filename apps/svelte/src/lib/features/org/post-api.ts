import type {
	DirectoryEntry,
	DeptStatus,
	Post,
	PostCategory,
	PostCreateInput,
	PostUpdateInput
} from '#lib/api-types.js';
import type { ListQueryParams } from '#lib/api-types.js';
import { ApiClientError, fetchApi, fetchApiList } from '#lib/api-client.js';
import { getErrorMessage } from '#lib/i18n/index.js';

/**
 * 岗位管理 API 层（对齐 React 端 features/org/post-api.ts，契约 v1.6.0 阶段 2）：
 * 列表（服务端分页）+ CRUD + 在职成员穿透；删除在职校验 409 拦截。
 */
/** 岗位列表查询前缀（useListQuery 会追加 'list' 段；失效按此前缀匹配） */
export const POSTS_LIST_QUERY_KEY = ['org', 'posts'] as const;

/** 岗位列表查询参数 */
export interface PostListParams extends ListQueryParams {
	deptId?: string;
	keyword?: string;
	category?: PostCategory;
	status?: DeptStatus;
	sort?: string;
	order?: 'asc' | 'desc';
}

/** GET /org/posts — 岗位列表（分页） */
export function fetchPosts(params: PostListParams = {}) {
	return fetchApiList<Post>('/org/posts', params);
}

/** POST /org/posts — 新增岗位 */
export function createPost(input: PostCreateInput) {
	return fetchApi<Post>('/org/posts', { method: 'POST', body: input });
}

/** PUT /org/posts/:id — 编辑岗位 */
export function updatePost(id: string, input: PostUpdateInput) {
	return fetchApi<Post>(`/org/posts/${encodeURIComponent(id)}`, { method: 'PUT', body: input });
}

/** DELETE /org/posts/:id — 删除岗位（在职人员 409 拦截；软删并清理 user_posts） */
export function deletePost(id: string) {
	return fetchApi<null>(`/org/posts/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** GET /org/posts/:id/members — 在职人数穿透（分页；仅在职且未删除用户） */
export function fetchPostMembers(id: string, page = 1, pageSize = 10) {
	return fetchApiList<DirectoryEntry>(`/org/posts/${encodeURIComponent(id)}/members`, {
		page,
		pageSize
	});
}

/** 岗位模块错误文案映射（未知 code 回退后端 message） */
export function getPostErrorMessage(error: unknown): string {
	const code = error instanceof ApiClientError ? error.code : undefined;

	switch (code) {
		case 'POST_NOT_FOUND':
			return getErrorMessage('errors.posts.notFound', '岗位不存在');
		case 'POST_NAME_EXISTS':
			return getErrorMessage('errors.posts.nameExists', '该组织下岗位名称已存在');
		case 'POST_HAS_ACTIVE_USERS':
			return getErrorMessage(
				'errors.posts.hasActiveUsers',
				'该岗位下存在在职人员，请先调岗或离职处理'
			);
		case 'DEPT_NOT_FOUND':
			return getErrorMessage('errors.depts.postDeptInvalid', '所属组织不存在或已停用');
		default:
			return error instanceof Error ? error.message : String(error);
	}
}
