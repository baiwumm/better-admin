import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { sanitizeNoticeHtml, useSanitizedNoticeHtml } from "../sanitize";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("sanitizeNoticeHtml（服务端无 DOM 环境）", () => {
  it("无 window 时返回空串且不抛错", () => {
    vi.stubGlobal("window", undefined);

    expect(typeof window).toBe("undefined");
    expect(() => sanitizeNoticeHtml("<p>hello</p>")).not.toThrow();
    expect(sanitizeNoticeHtml("<p>hello</p>")).toBe("");
  });
});

describe("useSanitizedNoticeHtml（服务端渲染）", () => {
  function NoticeContent({ html }: { html?: string }) {
    const sanitized = useSanitizedNoticeHtml(html);

    return createElement("div", {
      dangerouslySetInnerHTML: { __html: sanitized },
    });
  }

  it("SSR 渲染调用 hook 的组件不抛错，且正文输出空串", () => {
    vi.stubGlobal("window", undefined);

    const render = () =>
      renderToStaticMarkup(
        createElement(NoticeContent, { html: "<p>hello</p>" }),
      );

    expect(render).not.toThrow();
    expect(render()).toBe("<div></div>");
  });
});
