import DOMPurify from "dompurify";
import { useEffect, useState } from "react";

/**
 * 公告富文本 HTML 消毒（渲染端，契约 v1.7.0）。
 *
 * 公告内容由 Tiptap 编辑（schema 白名单过滤），但公告接口可被直接调用
 * 写入任意 HTML——渲染前必须经 DOMPurify 消毒，阻断存储型 XSS
 * （去除 script/事件属性/javascript: 协议等，仅保留常规富文本标签）。
 */
export function sanitizeNoticeHtml(html: string): string {
  if (typeof window === "undefined") return "";

  return DOMPurify.sanitize(html, {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ["style", "form", "input", "iframe"],
    FORBID_ATTR: ["style", "onerror", "onload", "onclick"],
  });
}

/**
 * SSR 安全的公告正文消毒 hook（与 Next 端同构，供跨端漂移检测）：
 * 首帧服务端/水合阶段统一输出空串，客户端挂载后再消毒填充。
 */
export function useSanitizedNoticeHtml(html: string | undefined): string {
  const [sanitized, setSanitized] = useState("");

  useEffect(() => {
    setSanitized(sanitizeNoticeHtml(html ?? ""));
  }, [html]);

  return sanitized;
}
