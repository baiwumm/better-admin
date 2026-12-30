import type { AuthUser } from "@/lib/api-types";

import { describe, expect, it, vi } from "vitest";

import {
  assertRoleAssignmentAllowed,
  assertUserRoleAssignment,
} from "../role-assignment";

vi.mock("server-only", () => ({}));
vi.mock("@/db/client", () => ({ db: { select: vi.fn() } }));

const operator: AuthUser = {
  id: "operator",
  username: "operator",
  displayName: "Operator",
  email: "operator@example.com",
  avatar: null,
  phone: null,
  tags: [],
  website: null,
  githubUsername: null,
  xUsername: null,
  roles: ["operator"],
  permissions: "7",
};

function role(
  id: string,
  permissions: bigint,
  options: { code?: string; enabled?: boolean } = {},
) {
  return {
    id,
    code: options.code ?? id,
    enabled: options.enabled ?? true,
    permissions,
  };
}

function expectError(run: () => void, status: number, code: string): void {
  let caught: unknown;

  try {
    run();
  } catch (error) {
    caught = error;
  }

  expect(caught).toMatchObject({ status, code });
}

describe("assertRoleAssignmentAllowed", () => {
  it("允许分配权限位为操作者有效权限子集的启用角色", () => {
    expect(() =>
      assertRoleAssignmentAllowed({
        operator,
        targetUserId: "target",
        roleIds: ["viewer"],
        roles: [role("viewer", 3n)],
        existingRoles: [],
      }),
    ).not.toThrow();
  });

  it("拒绝分配超出操作者权限位的角色", () => {
    expectError(
      () =>
        assertRoleAssignmentAllowed({
          operator,
          targetUserId: "target",
          roleIds: ["editor"],
          roles: [role("editor", 8n)],
          existingRoles: [],
        }),
      403,
      "ROLE_ASSIGNMENT_FORBIDDEN",
    );
  });

  it("拒绝普通操作者分配 super_admin", () => {
    expectError(
      () =>
        assertRoleAssignmentAllowed({
          operator,
          targetUserId: "target",
          roleIds: ["super"],
          roles: [role("super", -1n, { code: "super_admin" })],
          existingRoles: [],
        }),
      403,
      "ROLE_ASSIGNMENT_FORBIDDEN",
    );
  });

  it("拒绝普通操作者给自己增加角色", () => {
    expectError(
      () =>
        assertRoleAssignmentAllowed({
          operator,
          targetUserId: operator.id,
          roleIds: ["operator", "viewer"],
          roles: [role("operator", 7n), role("viewer", 1n)],
          existingRoles: [{ id: "operator", code: "operator" }],
        }),
      403,
      "ROLE_ASSIGNMENT_FORBIDDEN",
    );
  });

  it("拒绝普通操作者移除自己的角色", () => {
    expectError(
      () =>
        assertRoleAssignmentAllowed({
          operator,
          targetUserId: operator.id,
          roleIds: [],
          roles: [],
          existingRoles: [{ id: "operator", code: "operator" }],
        }),
      403,
      "ROLE_ASSIGNMENT_FORBIDDEN",
    );
  });

  it("允许普通操作者保持自己的角色集合不变", () => {
    expect(() =>
      assertRoleAssignmentAllowed({
        operator,
        targetUserId: operator.id,
        roleIds: ["operator"],
        roles: [role("operator", 7n)],
        existingRoles: [{ id: "operator", code: "operator" }],
      }),
    ).not.toThrow();
  });

  it("非超管移除 super_admin 绑定返回统一越界码", () => {
    expectError(
      () =>
        assertRoleAssignmentAllowed({
          operator,
          targetUserId: "target",
          roleIds: [],
          roles: [],
          existingRoles: [{ id: "super", code: "super_admin" }],
        }),
      403,
      "ROLE_ASSIGNMENT_FORBIDDEN",
    );
  });

  it("允许超级管理员分配 super_admin", () => {
    const superAdmin: AuthUser = {
      ...operator,
      roles: ["super_admin"],
      permissions: "9223372036854775807",
    };

    expect(() =>
      assertRoleAssignmentAllowed({
        operator: superAdmin,
        targetUserId: "target",
        roleIds: ["super"],
        roles: [role("super", -1n, { code: "super_admin" })],
        existingRoles: [],
      }),
    ).not.toThrow();
  });
});

type Executor = Parameters<typeof assertUserRoleAssignment>[0];

function queryResult<T>(rows: T[]) {
  const query = {
    from: () => query,
    where: () => query,
    orderBy: () => query,
    for: () => query,
    innerJoin: () => query,
    then: <TResult1 = T, TResult2 = never>(
      onfulfilled?: ((value: T[]) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?:
        ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
    ) => Promise.resolve(rows).then(onfulfilled, onrejected),
  };

  return query;
}

function executorWith(results: unknown[][]): Executor {
  return {
    select: vi.fn(() => queryResult(results.shift() ?? [])),
  } as unknown as Executor;
}

describe("assertUserRoleAssignment", () => {
  it("聚合同一角色的多条权限位，并拒绝聚合后越权", async () => {
    const executor = executorWith([
      [{ id: "viewer", code: "viewer", enabled: true }],
      [
        { roleId: "viewer", permissions: 1n },
        { roleId: "viewer", permissions: 8n },
      ],
      [],
    ]);

    await expect(
      assertUserRoleAssignment(executor, {
        operator,
        targetUserId: "target",
        roleIds: ["viewer"],
      }),
    ).rejects.toMatchObject({
      status: 403,
      code: "ROLE_ASSIGNMENT_FORBIDDEN",
    });
  });

  it("允许数据库快照中启用且权限为子集的角色", async () => {
    const executor = executorWith([
      [{ id: "viewer", code: "viewer", enabled: true }],
      [
        { roleId: "viewer", permissions: 1n },
        { roleId: "viewer", permissions: 2n },
      ],
      [],
    ]);

    await expect(
      assertUserRoleAssignment(executor, {
        operator,
        targetUserId: "target",
        roleIds: ["viewer"],
      }),
    ).resolves.toBeUndefined();
  });

  it("将已停用角色视为无效 roleIds", async () => {
    const executor = executorWith([
      [{ id: "disabled", code: "disabled", enabled: false }],
    ]);

    await expect(
      assertUserRoleAssignment(executor, {
        operator,
        targetUserId: "target",
        roleIds: ["disabled"],
      }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
  });

  it("拒绝数据库中不存在的角色", async () => {
    const executor = executorWith([[]]);

    await expect(
      assertUserRoleAssignment(executor, {
        operator,
        targetUserId: "target",
        roleIds: ["missing"],
      }),
    ).rejects.toMatchObject({ status: 400, code: "VALIDATION_ERROR" });
  });

  it("目标已有 super_admin 摘绑返回统一越界码", async () => {
    const executor = executorWith([[{ id: "super", code: "super_admin" }]]);

    await expect(
      assertUserRoleAssignment(executor, {
        operator,
        targetUserId: "target",
        roleIds: [],
      }),
    ).rejects.toMatchObject({
      status: 403,
      code: "ROLE_ASSIGNMENT_FORBIDDEN",
    });
  });
});
