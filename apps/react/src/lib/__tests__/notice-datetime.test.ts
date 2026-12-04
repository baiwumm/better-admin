import { afterEach, describe, expect, it, vi } from "vitest";

import { formatUtcOffset, toISOWithOffset } from "../notice-datetime";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("notice-datetime", () => {
  it.each([
    [0, "+00:00"],
    [480, "+08:00"],
    [345, "+05:45"],
    [-240, "-04:00"],
    [-210, "-03:30"],
    [-570, "-09:30"],
  ])("%i 分钟偏移格式化为 %s", (offset, expected) => {
    expect(formatUtcOffset(offset)).toBe(expected);
  });

  it("负的非整点时区不会多算一小时（E-4）", () => {
    vi.spyOn(Date.prototype, "getTimezoneOffset").mockReturnValue(210);

    expect(toISOWithOffset("2026-12-05T09:30")).toMatch(/:00-03:30$/);
  });

  it("空串与非法输入返回空串", () => {
    expect(toISOWithOffset("")).toBe("");
    expect(toISOWithOffset("not-a-date")).toBe("");
  });
});
