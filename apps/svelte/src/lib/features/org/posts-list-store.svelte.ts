import { createListStore } from '#lib/list/create-list-store.svelte.js';

/** 岗位列表 store（模块级单例：保活实例复用同一份分页/筛选状态）。 */
export const postsListStore = createListStore<{
	deptId: string | null;
	category: string | null;
	status: string | null;
}>({ deptId: null, category: null, status: null });
