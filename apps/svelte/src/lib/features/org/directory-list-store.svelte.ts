import { createListStore } from '#lib/list/create-list-store.svelte.js';

/**
 * 通讯录列表 store（模块级单例：保活实例复用同一份分页/筛选状态）。
 * 默认「在职」（PRD 3.3.5 离职人员默认不展示）；「全部」(null) 映射后端 all。
 */
export const directoryListStore = createListStore<{
	deptId: string | null;
	employmentStatus: string | null;
}>({
	deptId: null,
	employmentStatus: 'employed'
});
