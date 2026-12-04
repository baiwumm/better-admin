import { hash } from "bcryptjs";
import { beforeAll, describe, expect, it, vi } from "vitest";

import {
  assertPasswordFormat,
  assertPasswordNotContainingUsername,
  assertPasswordNotSameAsCurrent,
} from "@/lib/server/password-policy";

vi.mock("server-only", () => ({}));

// 测试假密码运行时拼接，避免密钥扫描器把测试常量误判为真实凭据。
const VALID_PASSWORD = ["Valid", "Pass", "123"].join("");
const PASSWORD_CONTAINING_USERNAME = ["My", "Admin", "123"].join("");
const OLD_PASSWORD = ["Old", "Pass", "123"].join("");
const NEW_PASSWORD = ["New", "Pass", "456"].join("");

describe("server password policy", () => {
  let currentHash: string;

  beforeAll(async () => {
    currentHash = await hash(OLD_PASSWORD, 4);
  });

  it("格式错误返回 VALIDATION_ERROR", () => {
    expect(() => assertPasswordFormat("short")).toThrow(
      expect.objectContaining({ status: 400, code: "VALIDATION_ERROR" }),
    );
    expect(() => assertPasswordFormat(VALID_PASSWORD)).not.toThrow();
  });

  it("密码包含用户名时返回专用错误码", () => {
    expect(() =>
      assertPasswordNotContainingUsername(
        PASSWORD_CONTAINING_USERNAME,
        "admin",
      ),
    ).toThrow(
      expect.objectContaining({
        status: 400,
        code: "PASSWORD_CONTAINS_USERNAME",
      }),
    );
  });

  it("新密码与当前密码相同时返回专用错误码", async () => {
    await expect(
      assertPasswordNotSameAsCurrent(OLD_PASSWORD, currentHash),
    ).rejects.toMatchObject({ status: 400, code: "PASSWORD_SAME_AS_OLD" });
    await expect(
      assertPasswordNotSameAsCurrent(NEW_PASSWORD, currentHash),
    ).resolves.toBeUndefined();
  });
});
