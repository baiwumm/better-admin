import { describe, expect, it } from "vitest";

import { isSafeInternalPath } from "../safe-redirect";

describe("isSafeInternalPath", () => {
  it("接受站内绝对路径（含 query / hash）", () => {
    expect(isSafeInternalPath("/")).toBe(true);
    expect(isSafeInternalPath("/org/users?page=2#top")).toBe(true);
    expect(isSafeInternalPath("/settings/dicts")).toBe(true);
  });

  it("拒绝协议相对与反斜杠变体", () => {
    expect(isSafeInternalPath("//evil.com")).toBe(false);
    expect(isSafeInternalPath("/\\evil.com")).toBe(false);
    expect(isSafeInternalPath("/org\\evil.com")).toBe(false);
  });

  it("拒绝绝对 URL 与协议片段", () => {
    expect(isSafeInternalPath("https://evil.com")).toBe(false);
    expect(isSafeInternalPath("javascript:alert(1)")).toBe(false);
    expect(isSafeInternalPath("/javascript:alert(1)")).toBe(false);
    expect(isSafeInternalPath("/http://evil.com")).toBe(false);
  });

  it("拒绝控制字符", () => {
    expect(isSafeInternalPath("/org\n/users")).toBe(false);
    expect(isSafeInternalPath("/org\u0000/users")).toBe(false);
  });

  it("拒绝相对路径", () => {
    expect(isSafeInternalPath("settings")).toBe(false);
    expect(isSafeInternalPath("../admin")).toBe(false);
  });
});
