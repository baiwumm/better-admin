import type { DictItem } from '#lib/api-types.js';
import { fetchApi } from '#lib/api-client.js';

/**
 * 全局字典缓存 store（对齐 React 端 stores/dict-store.ts）：
 * 业务页下拉筛选/表单选项统一消费字典数据，避免硬编码枚举。
 * 数据来源：GET /dict/types/:code/items（全量数组，不分页）；会话内内存态缓存。
 */
class DictStore {
	itemsByCode = $state<Record<string, DictItem[]>>({});
	loadingByCode = $state<Record<string, boolean>>({});

	/** 加载字典（已缓存直接返回；force=true 强制刷新）；失败抛错、不写入缓存。 */
	fetchDict = async (typeCode: string, force = false): Promise<DictItem[]> => {
		const cached = this.itemsByCode[typeCode];

		if (cached && !force) return cached;

		this.loadingByCode = { ...this.loadingByCode, [typeCode]: true };

		try {
			const items = await fetchApi<DictItem[]>(
				`/dict/types/${encodeURIComponent(typeCode)}/items`
			);

			this.itemsByCode = { ...this.itemsByCode, [typeCode]: items };
			this.loadingByCode = { ...this.loadingByCode, [typeCode]: false };

			return items;
		} catch (error) {
			this.loadingByCode = { ...this.loadingByCode, [typeCode]: false };
			throw error;
		}
	};

	/** 清除指定类型的缓存条目（字典类型被删除后调用）。 */
	clearDict = (typeCode: string) => {
		if (!(typeCode in this.itemsByCode)) return;

		const next = { ...this.itemsByCode };

		delete next[typeCode];
		this.itemsByCode = next;
	};

	/** 直接写入缓存（字典管理页在列表刷新完成后回填业务侧缓存）。 */
	setDict = (typeCode: string, items: DictItem[]) => {
		this.itemsByCode = { ...this.itemsByCode, [typeCode]: items };
	};

	/** 强制刷新指定类型的缓存（管理页保存后调用）；失败静默忽略。 */
	refreshDict = (typeCode: string) => {
		void this.fetchDict(typeCode, true).catch(() => {
			// 静默失败：管理页保存后的联动刷新，不额外打断用户
		});
	};
}

export const dictStore = new DictStore();

/** 取字典项的可选展示文本：优先 i18nKey 翻译，回退 label。 */
export function getDictItemLabel(item: DictItem, t: (key: string) => string): string {
	if (!item.i18nKey) return item.label;

	const translated = t(item.i18nKey);

	return translated === item.i18nKey ? item.label : translated;
}
