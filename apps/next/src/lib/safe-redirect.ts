/**
 * 站内跳转地址校验（?redirect= / ?from= 等用户可控参数的唯一校验入口）。
 *
 * 仅接受以单个 `/` 开头的同源绝对路径，拒绝：
 * - `//evil.com`（协议相对 URL）；
 * - `/\evil.com`（反斜杠会被 WHATWG URL 归一为协议相对 URL）；
 * - `https://evil.com` / `javascript:...` 等绝对 URL 或协议片段；
 * - 制表符、换行等控制字符（浏览器解析时可能被剥离/归一）。
 *
 * 校验时用 `new URL` 归一后要求 origin 与占位同源，防止尚未枚举的
 * 归一化绕过。
 */
export function isSafeInternalPath(value: string | null | undefined): boolean {
  if (!value || !value.startsWith("/")) return false;
  if (value.startsWith("//") || value.includes("\\")) return false;
  if (/[\u0000-\u001f\u007f]/.test(value)) return false;

  const base = new URL("https://internal.invalid");

  try {
    const target = new URL(value, base);

    return target.origin === base.origin;
  } catch {
    return false;
  }
}
