import { describe, expect, it } from "vitest";

import { isProtectedUser, isSuperAdminOperator } from "../user-protection";

const target = {
  id: "target",
  username: "member",
  roles: [{ code: "member" }],
};

describe("user-protection", () => {
  it("识别超级管理员操作者", () => {
    expect(
      isSuperAdminOperator({ id: "operator", roles: ["super_admin"] }),
    ).toBe(true);
    expect(isSuperAdminOperator({ id: "operator", roles: [] })).toBe(false);
    expect(isSuperAdminOperator(null)).toBe(false);
  });

  it("保护本人、内置 admin 与 super_admin 角色用户", () => {
    const operator = { id: "operator", roles: [] };

    expect(isProtectedUser({ ...target, id: "operator" }, operator)).toBe(true);
    expect(isProtectedUser({ ...target, username: "admin" }, operator)).toBe(
      true,
    );
    expect(
      isProtectedUser(
        { ...target, roles: [{ code: "super_admin" }] },
        operator,
      ),
    ).toBe(true);
  });

  it("超级管理员仅豁免其他 super_admin，不豁免本人与内置 admin", () => {
    const operator = { id: "operator", roles: ["super_admin"] };

    expect(
      isProtectedUser(
        { ...target, roles: [{ code: "super_admin" }] },
        operator,
      ),
    ).toBe(false);
    expect(isProtectedUser({ ...target, id: "operator" }, operator)).toBe(true);
    expect(isProtectedUser({ ...target, username: "admin" }, operator)).toBe(
      true,
    );
  });

  it("普通用户不受写操作保护", () => {
    expect(isProtectedUser(target, { id: "operator", roles: [] })).toBe(false);
  });
});
