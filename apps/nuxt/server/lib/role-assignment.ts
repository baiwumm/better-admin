import type { AuthUser } from '../../app/lib/api-types'

import { ServerApiError } from './http'
import { SUPER_ADMIN_ROLE_CODE } from './permissions'

/** 候选角色及其在 role_menus 中聚合出的有效权限位。 */
export interface RoleAssignmentRole {
  id: string
  code: string
  permissions: bigint
}

export interface RoleAssignmentValidationInput {
  operator: AuthUser
  targetUserId: string | null
  assignedRoles: RoleAssignmentRole[]
  targetHasSuperAdmin: boolean
  targetExistingRoleIds?: string[]
}

function forbidden(message: string): never {
  throw new ServerApiError(403, 'ROLE_ASSIGNMENT_FORBIDDEN', message)
}

/** BigInt 位运算天然兼容 -1n 全量角色权限与正数聚合权限。 */
function isPermissionSubset(candidatePermissions: bigint, operatorPermissions: bigint): boolean {
  return (candidatePermissions & ~operatorPermissions) === 0n
}

function hasSameRoleIds(currentRoleIds: string[], nextRoles: RoleAssignmentRole[]): boolean {
  const current = new Set(currentRoleIds)
  const next = new Set(nextRoles.map(role => role.id))

  return current.size === next.size && [...current].every(roleId => next.has(roleId))
}

/**
 * 用户角色分配边界（create/update 共用）：
 * - 非超管不能改变自己的角色集合（完全相同的集合允许），避免自助提权；
 * - 非超管不能分配 super_admin，也不能摘除他人已有的 super_admin 绑定；
 * - 非超管只能授予自身有效权限位子集内的角色。
 *
 * 最后超管归零仍由 users-service 事务内的角色行锁单独兜底。
 */
export function assertRoleAssignmentAllowed({
  operator,
  targetUserId,
  assignedRoles,
  targetHasSuperAdmin,
  targetExistingRoleIds
}: RoleAssignmentValidationInput): void {
  const operatorIsSuperAdmin = operator.roles.includes(SUPER_ADMIN_ROLE_CODE)

  if (!operatorIsSuperAdmin && targetUserId !== null && targetUserId === operator.id) {
    if (
      targetExistingRoleIds === undefined
      || !hasSameRoleIds(targetExistingRoleIds, assignedRoles)
    ) {
      forbidden('不能修改当前登录用户的角色')
    }

    return
  }

  const assignsSuperAdmin = assignedRoles.some(role => role.code === SUPER_ADMIN_ROLE_CODE)

  if (!operatorIsSuperAdmin && (assignsSuperAdmin || (targetHasSuperAdmin && !assignsSuperAdmin))) {
    forbidden('不能分配或摘除超级管理员角色')
  }

  if (operatorIsSuperAdmin) return

  const operatorPermissions = BigInt(operator.permissions)

  for (const role of assignedRoles) {
    if (!isPermissionSubset(role.permissions, operatorPermissions)) {
      forbidden('不能分配超出自身权限范围的角色')
    }
  }
}
