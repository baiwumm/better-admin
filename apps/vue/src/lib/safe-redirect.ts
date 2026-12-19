/**
 * 登录回跳地址校验（防开放重定向）：仅接受站内绝对路径。
 *
 * 拒绝项（任何一项命中即视为不安全）：
 * - 非 `/` 开头（含 `https://evil.com`、`javascript:...` 等绝对 URL）；
 * - 协议相对 `//evil.com`；
 * - 含反斜杠 `\`（部分浏览器/URL 解析会把它归一为 `/`，`/\evil.com` 可跳出站）；
 * - 含控制字符（可被用于绕过前缀判断或污染响应头）；
 * - 去掉开头斜杠后仍以危险协议片段开头（如 `/javascript:alert(1)`）；
 * - 以站内 origin 归一后 origin 不同（兜底拦截其它解析差异）。
 */
const DANGEROUS_PROTOCOL = /^(?:javascript|data|vbscript|file|http|https):/i;

function hasControlChar(value: string): boolean {
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;

    if (code <= 0x1f || code === 0x7f) return true;
  }

  return false;
}

export function isSafeInternalPath(value: string): boolean {
  if (!value.startsWith("/")) return false;
  if (value.startsWith("//")) return false;
  if (value.includes("\\")) return false;
  if (hasControlChar(value)) return false;
  if (DANGEROUS_PROTOCOL.test(value.replace(/^\/+/, ""))) return false;

  const origin = typeof location !== "undefined" ? location.origin : "";

  if (!origin) return false;

  try {
    return new URL(value, origin).origin === origin;
  } catch {
    return false;
  }
}
