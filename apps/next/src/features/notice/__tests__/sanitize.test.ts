// @vitest-environment jsdom

import { describe, expect, it } from "vitest";

import { sanitizeNoticeHtml } from "../sanitize";

function parseHtml(html: string): DocumentFragment {
  const template = document.createElement("template");

  template.innerHTML = sanitizeNoticeHtml(html);

  return template.content;
}

describe("sanitizeNoticeHtml", () => {
  it("保留常规富文本标签与安全属性", () => {
    const fragment = parseHtml(
      '<p class="intro">Hello <strong>world</strong><em>!</em></p>' +
        "<ul><li>one</li></ul>" +
        '<a href="https://example.com" rel="noreferrer">link</a>',
    );

    expect(fragment.querySelector("p")?.classList.contains("intro")).toBe(true);
    expect(fragment.querySelector("strong")?.textContent).toBe("world");
    expect(fragment.querySelector("em")?.textContent).toBe("!");
    expect(fragment.querySelector("ul li")?.textContent).toBe("one");
    expect(fragment.querySelector("a")?.getAttribute("href")).toBe(
      "https://example.com",
    );
    expect(fragment.querySelector("a")?.getAttribute("rel")).toBe("noreferrer");
  });

  it("剥离脚本与事件属性", () => {
    const fragment = parseHtml(
      '<script>alert(1)</script><p onclick="alert(1)">safe</p>' +
        '<img src="x" onerror="alert(1)">' +
        '<svg onload="alert(1)"></svg>',
    );

    expect(fragment.querySelector("script")).toBeNull();
    expect(fragment.querySelector("[onclick]")).toBeNull();
    expect(fragment.querySelector("[onerror]")).toBeNull();
    expect(fragment.querySelector("[onload]")).toBeNull();
    expect(fragment.querySelector("img")?.getAttribute("src")).toBe("x");
  });

  it("剥离 style/form/input/iframe 与内联样式", () => {
    const fragment = parseHtml(
      '<style>p{color:red}</style><p style="color:red">safe</p>' +
        '<form><input value="x"></form>' +
        '<iframe src="https://example.com"></iframe>',
    );

    expect(fragment.querySelector("style")).toBeNull();
    expect(fragment.querySelector("[style]")).toBeNull();
    expect(fragment.querySelector("form")).toBeNull();
    expect(fragment.querySelector("input")).toBeNull();
    expect(fragment.querySelector("iframe")).toBeNull();
    expect(fragment.querySelector("p")?.textContent).toBe("safe");
  });

  it("移除 javascript: 协议但保留安全链接", () => {
    const fragment = parseHtml(
      '<a href="javascript:alert(1)">bad</a>' +
        '<a href="https://example.com">good</a>',
    );
    const links = fragment.querySelectorAll("a");

    expect(links[0]?.hasAttribute("href")).toBe(false);
    expect(links[1]?.getAttribute("href")).toBe("https://example.com");
  });
});
