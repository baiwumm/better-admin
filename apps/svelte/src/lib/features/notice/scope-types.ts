/** 公告范围选择器的数据类型（.svelte 实例脚本不导出类型，统一放独立 .ts 模块）。 */

export interface ScopeOption {
	id: string;
	label: string;
	sublabel?: string;
	disabled?: boolean;
	avatar?: { src?: string | null; alt: string } | null;
}

export interface ScopePaging {
	hasMore: boolean;
	loading: boolean;
	loadMore: () => void;
}
