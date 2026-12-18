/**
 * DataTable 列设置持久化纯函数（对齐 React/Vue/Nuxt 的 column-setting 格式）：
 * - key：`column-setting:{userId}:{routePath}`（routePath 不含 query）；
 * - 存储值：v2 `{ hidden: string[], order: string[] }`，读取兼容 v1 字符串数组（仅隐藏列）；
 * - hidden 为隐藏的可隐藏列 id；order 为面板内可隐藏列的完整顺序（不含固定列）。
 */
export interface ColumnSettingStore {
	hidden: string[];
	order: string[];
}

const EMPTY_SETTING: ColumnSettingStore = { hidden: [], order: [] };

export function buildColumnSettingKey(userId: string, routePath: string): string {
	return `column-setting:${userId}:${routePath}`;
}

function isStringArray(value: unknown): value is string[] {
	return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

export function parseColumnSetting(raw: string | null): ColumnSettingStore {
	if (!raw) return { ...EMPTY_SETTING };

	let parsed: unknown;

	try {
		parsed = JSON.parse(raw);
	} catch {
		return { ...EMPTY_SETTING };
	}

	if (isStringArray(parsed)) return { hidden: [...parsed], order: [] };

	if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) {
		const record = parsed as { hidden?: unknown; order?: unknown };

		if (isStringArray(record.hidden) && isStringArray(record.order)) {
			return { hidden: [...record.hidden], order: [...record.order] };
		}
	}

	return { ...EMPTY_SETTING };
}

export function readColumnSetting(storageKey: string | undefined): ColumnSettingStore {
	if (!storageKey || typeof window === 'undefined') return { ...EMPTY_SETTING };

	try {
		return parseColumnSetting(window.localStorage.getItem(storageKey));
	} catch {
		return { ...EMPTY_SETTING };
	}
}

export function writeColumnSetting(
	storageKey: string | undefined,
	store: ColumnSettingStore,
	isDefault: boolean
): void {
	if (!storageKey || typeof window === 'undefined') return;

	try {
		if (isDefault) {
			window.localStorage.removeItem(storageKey);
		} else {
			window.localStorage.setItem(storageKey, JSON.stringify(store));
		}
	} catch {
		// 存储不可用时静默降级为会话内生效
	}
}

/** 恢复列顺序：过滤已删除列 id，新增列按默认顺序追加到末尾 */
export function restoreColumnOrder(storedOrder: string[], hideableIds: string[]): string[] {
	const valid = storedOrder.filter((id) => hideableIds.includes(id));

	return [...valid, ...hideableIds.filter((id) => !valid.includes(id))];
}

/** 把面板顺序合并进全 leaf 列顺序：固定列保持原位，可隐藏列依次占用其默认槽位 */
export function mergeColumnOrder(
	allIds: string[],
	hideableOrder: string[],
	isHideable: (id: string) => boolean
): string[] {
	const queue = [...hideableOrder];

	return allIds.map((id) => {
		if (!isHideable(id)) return id;

		return queue.length > 0 ? (queue.shift() as string) : id;
	});
}
