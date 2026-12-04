import { hash } from "bcryptjs";
import { beforeAll, describe, expect, it, vi } from "vitest";

import {
  assertPasswordFormat,
  assertPasswordNotContainingUsername,
  assertPasswordNotSameAsCurrent,
} from "@/lib/server/password-policy";

vi.mock("server-only", () => ({}));

describe("server password policy", () => {
  let currentHash: string;

  beforeAll(async () => {
    currentHash = await hash("OldPass123", 4);
  });

  it("格式错误返回 VALIDATION_ERROR", () => {
    expect(() => assertPasswordFormat("short")).toThrow(
      expect.objectContaining({ status: 400, code: "VALIDATION_ERROR" }),
    );
    expect(() => assertPasswordFormat("ValidPass123")).not.toThrow();
  });

  it("密码包含用户名时返回专用错误码", () => {
    expect(() =>
      assertPasswordNotContainingUsername("MyAdmin123", "admin"),
    ).toThrow(
      expect.objectContaining({
        status: 400,
        code: "PASSWORD_CONTAINS_USERNAME",
      }),
    );
  });

  it("新密码与当前密码相同时返回专用错误码", async () => {
    await expect(
      assertPasswordNotSameAsCurrent("OldPass123", currentHash),
    ).rejects.toMatchObject({ status: 400, code: "PASSWORD_SAME_AS_OLD" });
    await expect(
      assertPasswordNotSameAsCurrent("NewPass456", currentHash),
    ).resolves.toBeUndefined();
  });
});
