import type { DictItem, LogType } from '#lib/api-types.js';

/**
 * 日志类型元信息（对齐 React 端 features/logs/log-type.ts）：
 * 显示名以字典管理 log_type 为真源，字典不可用时回退内置 dict.log_type.*。
 */
export const LOG_TYPE_VALUES = [
	'operation',
	'login',
	'api',
	'error'
] as const satisfies readonly LogType[];

const LOG_TYPE_VALUE_SET = new Set<string>(LOG_TYPE_VALUES);

export function isLogType(value: string): value is LogType {
	return LOG_TYPE_VALUE_SET.has(value);
}

/** 日志类型 → Badge 语义色（未知类型回退默认中性） */
export function logTypeColor(type: string): 'default' | 'destructive' | 'secondary' {
	switch (type) {
		case 'login':
			return 'default';
		case 'error':
			return 'destructive';
		case 'api':
			return 'secondary';
		default:
			return 'secondary';
	}
}

/** 类型显示名：字典 i18nKey 翻译 → 字典 label → 内置 i18n → 原始值 */
export function logTypeLabel(
	type: string,
	dictItems: DictItem[] | undefined,
	t: (key: string) => string
): string {
	const item = dictItems?.find((d) => d.value === type);

	if (item?.i18nKey) {
		const translated = t(item.i18nKey);

		if (translated !== item.i18nKey) return translated;
	}
	if (item) return item.label;

	const builtinKey = `dict.log_type.${type}`;
	const builtin = t(builtinKey);

	return builtin !== builtinKey ? builtin : type;
}
