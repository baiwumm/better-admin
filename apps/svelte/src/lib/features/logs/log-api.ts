import type { Log, ListQueryParams } from '#lib/api-types.js';
import type { UserInfoUser } from '#lib/user-info.js';

import { ApiClientError, fetchApi, fetchApiList } from '#lib/api-client.js';
import { getErrorMessage } from '#lib/i18n/index.js';

/** 日志模块 API 层（对齐 React 端 features/logs/log-api.ts）。 */
export const LOGS_QUERY_KEY = ['logs'] as const;

export interface LogListParams extends ListQueryParams {
	type?: string;
}

/** GET /logs — 日志分页列表（created_at 倒序） */
export function fetchLogs(params: LogListParams) {
	return fetchApiList<Log>('/logs', params);
}

/** DELETE /logs/:id — 删除单条日志 */
export function deleteLog(id: string) {
	return fetchApi<null>(`/logs/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

/** DELETE /logs?ids= — 批量删除日志 */
export function batchDeleteLogs(ids: string[]) {
	const query = ids.map(encodeURIComponent).join(',');

	return fetchApi<null>(`/logs?ids=${query}`, { method: 'DELETE' });
}

/** Log 操作人摘要 → UserInfo 组件入参（无关联用户返回 null，显示占位符） */
export function logOperator(log: Log): UserInfoUser | null {
	if (!log.userId || !log.username) return null;

	return {
		username: log.username,
		displayName: log.displayName,
		email: log.email,
		avatar: log.avatar
	};
}

export function getLogErrorMessage(error: unknown): string {
	const code = error instanceof ApiClientError ? error.code : undefined;

	switch (code) {
		case 'LOG_NOT_FOUND':
			return getErrorMessage('errors.logs.notFound', '日志不存在');
		case 'INVALID_OPERATION':
			return getErrorMessage('errors.logs.invalidOperation', '部分日志 ID 无效');
		default:
			return error instanceof Error ? error.message : String(error);
	}
}
