import type {
	CreateUserInput,
	ListQueryParams,
	Role,
	UpdateUserInput,
	User,
	UserStatus
} from '#lib/api-types.js';

import { ApiClientError, fetchApi, fetchApiList } from '#lib/api-client.js';
import { getErrorMessage } from '#lib/i18n/index.js';

/**
 * 用户模块 API 层（对齐 React 端 features/users/user-api.ts）：
 * 列表（服务端分页 + 状态筛选）+ CRUD + 状态切换 + 重置密码 + 角色选项。
 */
export const USERS_QUERY_KEY = ['users'] as const;
export const ROLE_OPTIONS_QUERY_KEY = ['roles', 'options'] as const;

export interface UserListParams extends ListQueryParams {
	status?: string;
}

/** GET /users — 用户分页列表 */
export function fetchUsers(params: UserListParams) {
	return fetchApiList<User>('/users', params);
}

/** POST /users — 创建用户 */
export function createUser(input: CreateUserInput) {
	return fetchApi<User>('/users', { method: 'POST', body: input });
}

/** PUT /users/:id — 编辑用户 */
export function updateUser(id: string, input: UpdateUserInput) {
	return fetchApi<User>(`/users/${encodeURIComponent(id)}`, { method: 'PUT', body: input });
}

/** DELETE /users/:id — 删除用户（软删） */
export function deleteUser(id: string) {
	return fetchApi<null>(`/users/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** DELETE /users?ids= — 批量删除用户 */
export function batchDeleteUsers(ids: string[]) {
	const query = ids.map(encodeURIComponent).join(',');

	return fetchApi<null>(`/users?ids=${query}`, { method: 'DELETE' });
}

/** PUT /users/:id/status — 启用/停用用户 */
export function updateUserStatus(id: string, status: UserStatus) {
	return fetchApi<User>(`/users/${encodeURIComponent(id)}/status`, {
		method: 'PUT',
		body: { status }
	});
}

/** POST /users/:id/reset-password — 重置密码 */
export function resetUserPassword(id: string, newPassword: string) {
	return fetchApi<null>(`/users/${encodeURIComponent(id)}/reset-password`, {
		method: 'POST',
		body: { newPassword }
	});
}

/**
 * 角色下拉选项：GET /roles 的 pageSize 校验上限为 50，
 * 角色量超过 50 时按页续拉拼全；仅取启用角色。
 */
export async function fetchRoleOptions(): Promise<Role[]> {
	const pageSize = 50;
	const first = await fetchApiList<Role>('/roles', { page: 1, pageSize, enabled: 'true' });
	const roles = [...first.data];
	const totalPages = Math.ceil(first.pagination.total / pageSize);

	for (let current = 2; current <= totalPages; current++) {
		const next = await fetchApiList<Role>('/roles', { page: current, pageSize, enabled: 'true' });

		roles.push(...next.data);
	}

	return roles;
}

/** 用户模块错误文案映射（未知 code 回退后端 message） */
export function getUserErrorMessage(error: unknown): string {
	const code = error instanceof ApiClientError ? error.code : undefined;

	switch (code) {
		case 'USERNAME_EXISTS':
			return getErrorMessage('errors.users.usernameExists', '用户名已被占用');
		case 'EMAIL_EXISTS':
			return getErrorMessage('errors.users.emailExists', '邮箱已被占用');
		case 'USER_NOT_FOUND':
			return getErrorMessage('errors.users.notFound', '用户不存在或已被删除');
		case 'PASSWORD_CONTAINS_USERNAME':
			return getErrorMessage('errors.users.passwordContainsUsername', '密码不能包含用户名');
		case 'PASSWORD_SAME_AS_OLD':
			return getErrorMessage('errors.users.passwordSameAsOld', '新密码不能与该用户当前密码相同');
		case 'VALIDATION_ERROR':
			return getErrorMessage('errors.users.validation', '请求参数不合法，请检查表单后重试');
		case 'INVALID_OPERATION':
			return getErrorMessage(
				'errors.users.invalidOperation',
				'所选用户包含无效项，请刷新列表后重试'
			);
		case 'SELF_OPERATION_FORBIDDEN':
			return getErrorMessage('errors.users.selfOperationForbidden', '不能操作当前登录用户');
		case 'ADMIN_USER_PROTECTED':
			return getErrorMessage('errors.users.adminProtected', '系统内置管理员账号不可操作');
		case 'SUPER_ADMIN_USER_PROTECTED':
			return getErrorMessage(
				'errors.users.superAdminProtected',
				'该用户绑定了超级管理员角色，不可操作'
			);
		case 'SUPER_ADMIN_ROLE_BINDING_PROTECTED':
			return getErrorMessage(
				'errors.users.superAdminRoleBindingProtected',
				'不可移除或添加超级管理员角色绑定'
			);
		case 'ROLE_ASSIGNMENT_FORBIDDEN':
			return getErrorMessage(
				'errors.users.roleAssignmentForbidden',
				'不能授予超出自身权限的角色或变更超级管理员角色绑定'
			);
		case 'SUPER_ADMIN_LAST_PROTECTED':
			return getErrorMessage(
				'errors.users.superAdminLastProtected',
				'系统至少保留一个启用中的超级管理员绑定'
			);
		default:
			return error instanceof Error ? error.message : String(error);
	}
}
