import type { AuthUser } from '../../../app/lib/api-types'

import { describe, expect, it } from 'vitest'

import { assertRoleAssignmentAllowed } from '../role-assignment'

function makeOperator(overrides: Partial<AuthUser> = {}): AuthUser {
  return {
    id: 'operator-1',
    username: 'manager',
    displayName: 'Manager',
    email: 'manager@example.com',
    avatar: null,
    phone: null,
    tags: [],
    website: null,
    githubUsername: null,
    xUsername: null,
    roles: ['manager'],
    permissions: '15',
    ...overrides
  }
}

function expectForbidden(input: Parameters<typeof assertRoleAssignmentAllowed>[0]) {
  let thrown: unknown

  try {
    assertRoleAssignmentAllowed(input)
  } catch (error) {
    thrown = error
  }

  expect(thrown).toMatchObject({
    status: 403,
    code: 'ROLE_ASSIGNMENT_FORBIDDEN'
  })
}

describe('用户角色分配边界', () => {
  it('允许非超管授予自身聚合权限子集内的角色', () => {
    expect(() =>
      assertRoleAssignmentAllowed({
        operator: makeOperator(),
        targetUserId: 'user-2',
        assignedRoles: [
          { id: 'role-viewer', code: 'viewer', permissions: 3n },
          { id: 'role-editor', code: 'editor', permissions: 12n }
        ],
        targetHasSuperAdmin: false
      })
    ).not.toThrow()
  })

  it('拒绝非超管授予超出自身权限位的角色', () => {
    expectForbidden({
      operator: makeOperator(),
      targetUserId: 'user-2',
      assignedRoles: [{ id: 'role-admin', code: 'admin', permissions: 16n }],
      targetHasSuperAdmin: false
    })
  })

  it('拒绝非超管修改自己的角色，即使角色权限没有提升', () => {
    expectForbidden({
      operator: makeOperator(),
      targetUserId: 'operator-1',
      assignedRoles: [{ id: 'role-viewer', code: 'viewer', permissions: 3n }],
      targetExistingRoleIds: ['role-old'],
      targetHasSuperAdmin: false
    })
  })

  it('拒绝非超管分配 super_admin，即使操作者权限位为全量', () => {
    expectForbidden({
      operator: makeOperator({ permissions: '9223372036854775807' }),
      targetUserId: 'user-2',
      assignedRoles: [{ id: 'role-super', code: 'super_admin', permissions: -1n }],
      targetHasSuperAdmin: false
    })
  })

  it('拒绝非超管摘除他人已有的 super_admin 绑定', () => {
    expectForbidden({
      operator: makeOperator(),
      targetUserId: 'user-2',
      assignedRoles: [],
      targetHasSuperAdmin: true
    })
  })

  it('不会把普通角色的 -1n 全量位误判为可被正数权限覆盖', () => {
    expectForbidden({
      operator: makeOperator({ permissions: '9223372036854775807' }),
      targetUserId: 'user-2',
      assignedRoles: [{ id: 'role-legacy', code: 'legacy-full', permissions: -1n }],
      targetHasSuperAdmin: false
    })
  })

  it('允许超管分配 super_admin 或执行超管间角色调整', () => {
    const operator = makeOperator({
      roles: ['super_admin'],
      permissions: '9223372036854775807'
    })

    expect(() =>
      assertRoleAssignmentAllowed({
        operator,
        targetUserId: 'user-2',
        assignedRoles: [{ id: 'role-super', code: 'super_admin', permissions: -1n }],
        targetHasSuperAdmin: false
      })
    ).not.toThrow()

    expect(() =>
      assertRoleAssignmentAllowed({
        operator,
        targetUserId: 'user-2',
        assignedRoles: [],
        targetHasSuperAdmin: true
      })
    ).not.toThrow()
  })

  it('允许非超管提交与自己现有角色集合完全一致的更新', () => {
    expect(() =>
      assertRoleAssignmentAllowed({
        operator: makeOperator(),
        targetUserId: 'operator-1',
        assignedRoles: [
          { id: 'role-viewer', code: 'viewer', permissions: 3n },
          { id: 'role-editor', code: 'editor', permissions: 12n }
        ],
        targetHasSuperAdmin: false,
        targetExistingRoleIds: ['role-editor', 'role-viewer']
      })
    ).not.toThrow()
  })
})
