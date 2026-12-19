import { describe, expect, it } from 'vitest';
import { isSafeInternalPath } from '../safe-redirect.js';

const ORIGIN = 'https://svelte.better-admin.cc';

describe('isSafeInternalPath', () => {
	it('接受站内绝对路径（含查询串 / hash）', () => {
		expect(isSafeInternalPath('/', ORIGIN)).toBe(true);
		expect(isSafeInternalPath('/settings/users', ORIGIN)).toBe(true);
		expect(isSafeInternalPath('/org/notices/n-1?tab=read#top', ORIGIN)).toBe(true);
	});

	it('拒绝协议相对地址', () => {
		expect(isSafeInternalPath('//evil.com', ORIGIN)).toBe(false);
		expect(isSafeInternalPath('//evil.com/path', ORIGIN)).toBe(false);
	});

	it('拒绝反斜杠变体与空白 / 控制字符', () => {
		expect(isSafeInternalPath('/\\evil.com', ORIGIN)).toBe(false);
		expect(isSafeInternalPath('/\t/evil.com', ORIGIN)).toBe(false);
		expect(isSafeInternalPath('/\nsettings', ORIGIN)).toBe(false);
		expect(isSafeInternalPath('/\u0000evil', ORIGIN)).toBe(false);
	});

	it('拒绝完整 URL 与协议片段', () => {
		expect(isSafeInternalPath('https://evil.com', ORIGIN)).toBe(false);
		expect(isSafeInternalPath('http://evil.com/path', ORIGIN)).toBe(false);
		expect(isSafeInternalPath('javascript:alert(1)', ORIGIN)).toBe(false);
		expect(isSafeInternalPath('/javascript:alert(1)', ORIGIN)).toBe(false);
	});

	it('拒绝非绝对路径与非字符串', () => {
		expect(isSafeInternalPath('settings/users', ORIGIN)).toBe(false);
		expect(isSafeInternalPath('?redirect=/x', ORIGIN)).toBe(false);
		expect(isSafeInternalPath('', ORIGIN)).toBe(false);
		expect(isSafeInternalPath(null, ORIGIN)).toBe(false);
		expect(isSafeInternalPath(undefined, ORIGIN)).toBe(false);
	});

	it('归一化后仍要求同源', () => {
		expect(isSafeInternalPath('/path', 'https://app.example.com:8443')).toBe(true);
	});
});
