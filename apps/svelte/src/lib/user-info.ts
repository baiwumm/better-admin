/** 用户摘要最小形状（AuthUser / Log 操作人摘要 / User 均满足） */
export interface UserInfoUser {
	username: string;
	displayName?: string | null;
	email?: string | null;
	avatar?: string | null;
}
