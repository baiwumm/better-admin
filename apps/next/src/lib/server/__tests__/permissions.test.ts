import { describe, expect, it, vi } from "vitest";

import { assertValidBits } from "../permissions";

vi.mock("server-only", () => ({}));

describe("assertValidBits", () => {
  it("接受合法权限位组合并返回 bigint", () => {
    expect(assertValidBits("1023")).toBe(1023n);
  });

  it("接受两种超级管理员全量位表示", () => {
    expect(assertValidBits("-1")).toBe(-1n);
    expect(assertValidBits("9223372036854775807")).toBe(9223372036854775807n);
  });

  it("拒绝越界权限位", () => {
    expect(() => assertValidBits("1024")).toThrow("permissions 包含非法权限位");
  });

  it("拒绝非整数字符串", () => {
    expect(() => assertValidBits("1.5")).toThrow(
      "permissions 不是合法的位掩码",
    );
  });
});
