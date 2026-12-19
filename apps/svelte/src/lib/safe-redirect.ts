/** `/javascript:` 这类「路径段里塞协议」的写法。 */
const PATH_PROTOCOL = /^\/[a-z][a-z0-9+.-]*:/i;

function hasControlChar(value: string): boolean {
	for (let i = 0; i < value.length; i++) {
		const code = value.charCodeAt(i);

		if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) return true;
	}

	return false;
}

/**
 * 登录回跳地址校验（防开放重定向）。
 *
 * 只接受「站内绝对路径」：必须以 `/` 开头，且经 `new URL(value, origin)` 归一后
 * 仍与当前站点同源。协议相对地址（`//evil.com`）、反斜杠变体（`/\evil.com`）、
 * 控制字符、完整 URL / 协议片段一律拒绝；SvelteKit `goto` 对跨源地址会抛错，
 * 所以必须在调用前拦住。
 */
export function isSafeInternalPath(value: unknown, origin: string): value is string {
	if (typeof value !== 'string' || value.length === 0) return false;
	// 仅站内绝对路径；协议相对 `//host` 与反斜杠变体直接拒绝
	if (!value.startsWith('/') || value.startsWith('//')) return false;
	if (value.includes('\\')) return false;
	if (hasControlChar(value)) return false;
	// 完整协议 / 路径内协议片段
	if (value.includes('://') || PATH_PROTOCOL.test(value)) return false;

	try {
		const url = new URL(value, origin);

		// 归一化后必须仍是同源站内路径（防 URL 解析把 `\`、空白等折叠成跨源地址）
		return url.origin === origin && url.pathname.startsWith('/');
	} catch {
		return false;
	}
}
