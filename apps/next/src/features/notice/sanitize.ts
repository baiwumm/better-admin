"use client";

import DOMPurify from "dompurify";
import { useEffect, useState } from "react";

/**
 * 公告富文本 HTML 消毒（渲染端，契约 v1.7.0）。
 *
 * 公告内容由 Tiptap 编辑（schema 白名单过滤），但公告接口可被直接调用
 * 写入任意 HTML——渲染前必须经 DOMPurify 消毒，阻断存储型 XSS
 * （去除 script/事件属性/javascript: 协议等，仅保留常规富文本标签）。
 *
 * SSR 保护：Node 环境下 `dompurify` 的默认导出是未绑定 DOM 的工厂函数
 * （没有 `.sanitize`），直接调用会抛 TypeError。服务端渲染阶段返回空串，
 * 正文内容由 useSanitizedNoticeHtml 在浏览器挂载后消毒填充。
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
 * SSR 安全的公告正文消毒 hook。
 *
 * 首帧（服务端渲染 + 客户端水合）统一输出空串，避免 Node 调用 DOMPurify
 * 崩溃与 hydration 内容不一致；`useEffect` 只在浏览器执行，挂载后消毒并
 * setState，随后按内容变化重新消毒。代价是正文在客户端挂载后一帧出现。
 */
export function useSanitizedNoticeHtml(html: string | undefined): string {
  const [sanitized, setSanitized] = useState("");

  useEffect(() => {
    setSanitized(sanitizeNoticeHtml(html ?? ""));
  }, [html]);

  return sanitized;
}
