import { describe, expect, it } from "vitest";

import {
  findInvalidBooleanField,
  isEntryDate,
  isStringArray,
} from "@/lib/server/validation";

describe("server validation", () => {
  it("字符串数组拒绝数字元素与非数组", () => {
    expect(isStringArray(["a", "b"])).toBe(true);
    expect(isStringArray([])).toBe(true);
    expect(isStringArray(["a", 1])).toBe(false);
    expect(isStringArray("a")).toBe(false);
  });

  it("入职日期只接受 YYYY-MM-DD", () => {
    expect(isEntryDate("2026-12-04")).toBe(true);
    expect(isEntryDate("2026/12/04")).toBe(false);
    expect(isEntryDate("")).toBe(false);
    expect(isEntryDate(null)).toBe(false);
  });

  it("布尔字段拒绝字符串与 null", () => {
    expect(findInvalidBooleanField({ enabled: false }, ["enabled"])).toBeNull();
    expect(findInvalidBooleanField({}, ["enabled"])).toBeNull();
    expect(findInvalidBooleanField({ enabled: "false" }, ["enabled"])).toBe(
      "enabled",
    );
    expect(findInvalidBooleanField({ keepAlive: null }, ["keepAlive"])).toBe(
      "keepAlive",
    );
  });
});
