import { createListStore } from '#lib/list/create-list-store.svelte.js';

/** 我的公告列表 store（模块级单例：保活实例复用同一份分页/筛选状态）。 */
export const myNoticesListStore = createListStore<{ readStatus: 'all' | 'read' | 'unread' }>({
	readStatus: 'all'
});
