import { describe, expect, it } from "vitest";

import {
  findInvalidBooleanField,
  isEntryDate,
  isEnumValue,
  isNonEmptyString,
  isNonNegativeInteger,
  isStringArray,
  isStringInRange,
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

  it("枚举只接受白名单字符串", () => {
    expect(isEnumValue("active", ["active", "disabled"])).toBe(true);
    expect(isEnumValue("unknown", ["active", "disabled"])).toBe(false);
    expect(isEnumValue(1, ["active", "disabled"])).toBe(false);
  });

  it("sort 只接受非负整数", () => {
    expect(isNonNegativeInteger(0)).toBe(true);
    expect(isNonNegativeInteger(-1)).toBe(false);
    expect(isNonNegativeInteger(1.5)).toBe(false);
    expect(isNonNegativeInteger("1")).toBe(false);
  });

  it("字符串长度与非空约束", () => {
    expect(isStringInRange("", 0, 50)).toBe(true);
    expect(isStringInRange("x".repeat(51), 0, 50)).toBe(false);
    expect(isNonEmptyString("x")).toBe(true);
    expect(isNonEmptyString("")).toBe(false);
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
