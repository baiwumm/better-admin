import { createListStore } from '#lib/list/create-list-store.svelte.js';

/** 公告管理列表 store（模块级单例：保活实例复用同一份分页/筛选状态）。 */
export const noticesListStore = createListStore<{ status: string | null }>({ status: null });
