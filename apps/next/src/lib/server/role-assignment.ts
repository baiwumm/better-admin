import "server-only";

import type { AuthUser } from "@/lib/api-types";
import type { db } from "@/db/client";

import { eq, inArray } from "drizzle-orm";

import { roleMenus, roles, userRoles } from "@/db/schema";
import { ServerApiError } from "@/lib/server/http";
import { SUPER_ADMIN_ROLE_CODE } from "@/lib/server/permissions";

interface ExistingRoleBinding {
  id: string;
  code: string;
}

interface AssignableRole extends ExistingRoleBinding {
  enabled: boolean;
  permissions: bigint;
}

export interface RoleAssignmentCheckInput {
  operator: AuthUser;
  targetUserId: string;
  roleIds: string[];
  roles: AssignableRole[];
  existingRoles: ExistingRoleBinding[];
}

type DatabaseExecutor = Pick<typeof db, "select">;

function forbidAssignment(message: string): never {
  throw new ServerApiError(403, "ROLE_ASSIGNMENT_FORBIDDEN", message);
}

/**
 * 校验一次角色全量分配是否超出操作者的授权边界。
 *
 * 普通操作者只能分配权限位为自身有效权限子集的角色，不能分配 super_admin，
 * 也不能改变自己的角色集合；角色启用性由数据库快照加载层校验。
 * 超级管理员保留既有管理能力。
 */
export function assertRoleAssignmentAllowed(
  input: RoleAssignmentCheckInput,
): void {
  const { operator, targetUserId, roleIds, existingRoles } = input;
  const operatorIsSuperAdmin = operator.roles.includes(SUPER_ADMIN_ROLE_CODE);

  if (operatorIsSuperAdmin) {
    return;
  }

  const nextRoleIds = new Set(roleIds);
  const existingRoleIds = new Set(existingRoles.map((role) => role.id));
  const removesSuperAdmin = existingRoles.some(
    (role) => role.code === SUPER_ADMIN_ROLE_CODE && !nextRoleIds.has(role.id),
  );

  if (removesSuperAdmin) {
    forbidAssignment("不能变更超级管理员角色绑定");
  }

  if (input.roles.some((role) => role.code === SUPER_ADMIN_ROLE_CODE)) {
    forbidAssignment("不能分配超级管理员角色");
  }

  if (targetUserId === operator.id) {
    const unchanged =
      nextRoleIds.size === existingRoleIds.size &&
      [...nextRoleIds].every((roleId) => existingRoleIds.has(roleId));

    if (!unchanged) {
      forbidAssignment("不能修改自己的角色");
    }

    // 集合未变时不构成新的授权，避免角色权限刚调整就阻断个人资料保存。
    return;
  }

  const operatorPermissions = BigInt(operator.permissions);

  for (const role of input.roles) {
    if ((role.permissions & ~operatorPermissions) !== 0n) {
      forbidAssignment("不能授予超出自身权限的角色");
    }
  }
}

/**
 * 在事务内加载角色授权快照并执行边界校验。
 *
 * 角色行使用 FOR UPDATE 锁定，与角色授权保存串行化，避免校验后角色权限被
 * 并发提升造成 TOCTOU 越权。目标用户的并发更新由调用方锁用户行串行化。
 */
export async function assertUserRoleAssignment(
  executor: DatabaseExecutor,
  input: Omit<RoleAssignmentCheckInput, "existingRoles" | "roles">,
): Promise<void> {
  const roleIds = [...new Set(input.roleIds)];
  const roleRows =
    roleIds.length > 0
      ? await executor
          .select({
            id: roles.id,
            code: roles.code,
            enabled: roles.enabled,
          })
          .from(roles)
          .where(inArray(roles.id, roleIds))
          .orderBy(roles.id)
          .for("update")
      : [];

  if (roleRows.length !== roleIds.length) {
    throw new ServerApiError(400, "VALIDATION_ERROR", "包含无效的角色");
  }

  if (roleRows.some((role) => !role.enabled)) {
    throw new ServerApiError(400, "VALIDATION_ERROR", "包含已停用的角色");
  }

  const permissionRows =
    roleRows.length > 0
      ? await executor
          .select({
            roleId: roleMenus.roleId,
            permissions: roleMenus.permissions,
          })
          .from(roleMenus)
          .where(
            inArray(
              roleMenus.roleId,
              roleRows.map((role) => role.id),
            ),
          )
      : [];
  const permissionsByRole = new Map<string, bigint>();

  for (const row of permissionRows) {
    permissionsByRole.set(
      row.roleId,
      (permissionsByRole.get(row.roleId) ?? 0n) | row.permissions,
    );
  }

  const requestedRoles: AssignableRole[] = roleRows.map((role) => ({
    ...role,
    permissions: permissionsByRole.get(role.id) ?? 0n,
  }));
  const existingRoles = input.operator.roles.includes(SUPER_ADMIN_ROLE_CODE)
    ? []
    : await executor
        .select({ id: roles.id, code: roles.code })
        .from(userRoles)
        .innerJoin(roles, eq(userRoles.roleId, roles.id))
        .where(eq(userRoles.userId, input.targetUserId));

  assertRoleAssignmentAllowed({
    ...input,
    roles: requestedRoles,
    existingRoles,
  });
}
