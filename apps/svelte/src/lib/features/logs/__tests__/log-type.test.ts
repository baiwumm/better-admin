import { describe, expect, it } from 'vitest';

import { isLogType, logTypeColor, logTypeLabel, LOG_TYPE_VALUES } from '../log-type';

describe('log-type', () => {
	it('契约四枚举识别', () => {
		expect(LOG_TYPE_VALUES).toEqual(['operation', 'login', 'api', 'error']);
		expect(isLogType('login')).toBe(true);
		expect(isLogType('unknown')).toBe(false);
	});

	it('类型颜色映射', () => {
		expect(logTypeColor('login')).toBe('default');
		expect(logTypeColor('error')).toBe('destructive');
		expect(logTypeColor('api')).toBe('secondary');
		expect(logTypeColor('operation')).toBe('secondary');
	});

	it('类型显示名：字典 i18nKey → 字典 label → 内置 i18n → 原始值', () => {
		const identity = (key: string) => key;
		const tWithBuiltin = (key: string) => (key === 'dict.log_type.login' ? '登录' : key);

		expect(
			logTypeLabel(
				'login',
				[{ value: 'login', label: '登录', i18nKey: 'dict.log_type.login' } as never],
				tWithBuiltin
			)
		).toBe('登录');
		expect(
			logTypeLabel('login', [{ value: 'login', label: '登录', i18nKey: '' } as never], tWithBuiltin)
		).toBe('登录');
		expect(logTypeLabel('login', undefined, tWithBuiltin)).toBe('登录');
		expect(logTypeLabel('login', undefined, identity)).toBe('login');
	});
});
