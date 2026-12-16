import { createListStore } from '#lib/list/create-list-store.svelte.js';

/** 用户列表 store（模块级单例：保活实例复用同一份分页/筛选状态）。 */
export const usersListStore = createListStore<{ status: string | null }>({ status: null });
