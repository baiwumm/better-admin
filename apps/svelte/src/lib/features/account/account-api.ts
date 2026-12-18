import type {
	AccountProfile,
	UpdateAccountEmailInput,
	UpdateAccountPasswordInput,
	UpdateAccountProfileInput
} from '#lib/api-types.js';

import { ApiClientError, fetchApi } from '#lib/api-client.js';
import { getErrorMessage } from '#lib/i18n/index.js';

/**
 * 我的账户 API 层（契约 v1.5.0，/account/* 自助接口）：
 * 详情 + 基本资料 + 邮箱 + 密码 + 头像上传（对齐 React 端 features/account/account-api.ts）。
 */
export const ACCOUNT_PROFILE_QUERY_KEY = ['account', 'profile'] as const;

export type OnAccountProfileSaved = (updated: AccountProfile) => void;

/** GET /account/profile */
export function fetchAccountProfile() {
	return fetchApi<AccountProfile>('/account/profile');
}

/** PUT /account/profile — 修改基本信息 */
export function updateAccountProfile(input: UpdateAccountProfileInput) {
	return fetchApi<AccountProfile>('/account/profile', { method: 'PUT', body: input });
}

/** PUT /account/email — 修改邮箱（当前密码错误 400 / 邮箱冲突 409） */
export function updateAccountEmail(input: UpdateAccountEmailInput) {
	return fetchApi<AccountProfile>('/account/email', { method: 'PUT', body: input });
}

/** PUT /account/password — 修改密码（成功后当前会话立即失效） */
export function updateAccountPassword(input: UpdateAccountPasswordInput) {
	return fetchApi<null>('/account/password', { method: 'PUT', body: input });
}

/** POST /account/avatar — 上传裁剪后的头像（multipart），返回新头像 URL */
export function uploadAccountAvatar(blob: Blob) {
	const form = new FormData();

	form.append('file', blob, 'avatar.webp');

	return fetchApi<{ avatar: string }>('/account/avatar', { method: 'POST', body: form });
}

/** DELETE /account/avatar — 删除头像（置空并尽力清理 Storage 对象） */
export function deleteAccountAvatar() {
	return fetchApi<AccountProfile>('/account/avatar', { method: 'DELETE' });
}

/** 我的账户模块错误文案映射（未知 code 回退后端 message） */
export function getAccountErrorMessage(error: unknown): string {
	const code = error instanceof ApiClientError ? error.code : undefined;

	switch (code) {
		case 'CURRENT_PASSWORD_INCORRECT':
			return getErrorMessage('errors.account.currentPasswordIncorrect', '当前密码不正确');
		case 'PASSWORD_CONTAINS_USERNAME':
			return getErrorMessage('errors.account.passwordContainsUsername', '新密码不能包含用户名');
		case 'PASSWORD_SAME_AS_OLD':
			return getErrorMessage('errors.account.passwordSameAsOld', '新密码不能与当前密码相同');
		case 'EMAIL_EXISTS':
			return getErrorMessage('errors.account.emailExists', '邮箱已被占用');
		case 'AVATAR_FILE_INVALID':
			return getErrorMessage(
				'errors.account.avatarInvalid',
				'头像文件类型不支持，仅支持 webp / png / jpeg'
			);
		case 'AVATAR_FILE_TOO_LARGE':
			return getErrorMessage('errors.account.avatarTooLarge', '头像文件不能超过 2MB');
		case 'AVATAR_UPLOAD_FAILED':
			return getErrorMessage('errors.account.avatarUploadFailed', '头像上传失败，请稍后重试');
		case 'VALIDATION_ERROR':
			return getErrorMessage('errors.account.validation', '请求参数不合法，请检查表单后重试');
		default:
			return error instanceof Error ? error.message : String(error);
	}
}
