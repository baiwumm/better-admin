import type { AuthUser } from '../../../app/lib/api-types'

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { createUser, updateUser } from '../users-service'

const {
  selectMock,
  txSelectMock,
  txInsertMock,
  txUpdateMock,
  txDeleteMock,
  transactionMock,
  findUserMock
} = vi.hoisted(() => ({
  selectMock: vi.fn(),
  txSelectMock: vi.fn(),
  txInsertMock: vi.fn(),
  txUpdateMock: vi.fn(),
  txDeleteMock: vi.fn(),
  transactionMock: vi.fn(),
  findUserMock: vi.fn()
}))

vi.mock('../../db/client', () => ({
  db: {
    select: selectMock,
    transaction: transactionMock,
    query: {
      users: {
        findFirst: findUserMock
      }
    }
  }
}))

function queryReturning(result: unknown[]) {
  return {
    from: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    leftJoin: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    for: vi.fn().mockResolvedValue(result),
    then: (resolve: (value: unknown[]) => unknown, reject: (reason?: unknown) => unknown) =>
      Promise.resolve(result).then(resolve, reject)
  }
}

function mutationQuery() {
  return {
    values: vi.fn().mockResolvedValue(undefined),
    set: vi.fn().mockReturnThis(),
    where: vi.fn().mockResolvedValue(undefined)
  }
}

function makeTx() {
  return {
    select: txSelectMock,
    insert: txInsertMock,
    update: txUpdateMock,
    delete: txDeleteMock
  }
}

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

function existingUser(overrides: Record<string, unknown> = {}) {
  return {
    id: 'user-2',
    username: 'alice',
    email: 'alice@example.com',
    displayName: 'Alice',
    avatar: null,
    phone: null,
    tags: [],
    lastLoginAt: null,
    website: null,
    githubUsername: null,
    xUsername: null,
    deptId: null,
    employeeNo: null,
    employmentStatus: 'employed',
    entryDate: null,
    gender: null,
    status: 'active',
    tokenVersion: 0,
    deletedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides
  }
}

function mockAssignedRole(code: string, permissions: bigint, roleId = 'role-1', enabled = true) {
  const roleQuery = queryReturning([{ id: roleId, code, enabled }])
  const permissionQuery = queryReturning([{ roleId, permissions }])

  txSelectMock.mockReturnValueOnce(roleQuery).mockReturnValueOnce(permissionQuery)

  return { roleQuery, permissionQuery }
}

function mockLockedUser(overrides: Record<string, unknown> = {}) {
  const userQuery = queryReturning([existingUser(overrides)])

  txSelectMock.mockReturnValueOnce(userQuery)

  return userQuery
}

describe('用户服务角色分配边界', () => {
  beforeEach(() => {
    selectMock.mockReset()
    txSelectMock.mockReset()
    txInsertMock.mockReset()
    txUpdateMock.mockReset()
    txDeleteMock.mockReset()
    transactionMock.mockReset()
    findUserMock.mockReset()
    txInsertMock.mockReturnValue(mutationQuery())
    txUpdateMock.mockReturnValue(mutationQuery())
    txDeleteMock.mockReturnValue(mutationQuery())
    transactionMock.mockImplementation(async callback => callback(makeTx()))
  })

  it('创建用户时拒绝非超管授予超出自身权限的角色', async () => {
    const { roleQuery } = mockAssignedRole('admin', 16n)

    await expect(
      createUser(
        {
          username: 'new-user',
          email: 'new@example.com',
          password: 'StrongPass123!',
          displayName: 'New User',
          roleIds: ['role-1']
        },
        makeOperator()
      )
    ).rejects.toMatchObject({
      status: 403,
      code: 'ROLE_ASSIGNMENT_FORBIDDEN'
    })

    expect(transactionMock).toHaveBeenCalledTimes(1)
    expect(roleQuery.orderBy).toHaveBeenCalledTimes(1)
    expect(roleQuery.for).toHaveBeenCalledWith('update')
    expect(selectMock).not.toHaveBeenCalled()
    expect(txInsertMock).not.toHaveBeenCalled()
  })

  it('创建用户时拒绝非超管绑定 super_admin', async () => {
    const { roleQuery } = mockAssignedRole('super_admin', -1n, 'role-super')

    await expect(
      createUser(
        {
          username: 'new-user',
          email: 'new@example.com',
          password: 'StrongPass123!',
          displayName: 'New User',
          roleIds: ['role-super']
        },
        makeOperator({ permissions: '9223372036854775807' })
      )
    ).rejects.toMatchObject({
      status: 403,
      code: 'ROLE_ASSIGNMENT_FORBIDDEN'
    })

    expect(transactionMock).toHaveBeenCalledTimes(1)
    expect(roleQuery.for).toHaveBeenCalledWith('update')
    expect(selectMock).not.toHaveBeenCalled()
    expect(txInsertMock).not.toHaveBeenCalled()
  })

  it('创建用户时拒绝停用角色并返回 VALIDATION_ERROR', async () => {
    const { roleQuery } = mockAssignedRole('disabled-role', 3n, 'role-disabled', false)

    await expect(
      createUser(
        {
          username: 'new-user',
          email: 'new@example.com',
          password: 'StrongPass123!',
          displayName: 'New User',
          roleIds: ['role-disabled']
        },
        makeOperator()
      )
    ).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR'
    })

    expect(transactionMock).toHaveBeenCalledTimes(1)
    expect(roleQuery.for).toHaveBeenCalledWith('update')
    expect(selectMock).not.toHaveBeenCalled()
    expect(txInsertMock).not.toHaveBeenCalled()
  })

  it('更新用户时拒绝非超管修改自己的角色', async () => {
    findUserMock.mockResolvedValue(existingUser({ id: 'operator-1' }))
    const userQuery = mockLockedUser({ id: 'operator-1' })
    const { roleQuery } = mockAssignedRole('viewer', 3n)
    txSelectMock.mockReturnValueOnce(queryReturning([{ roleId: 'role-old' }]))

    await expect(
      updateUser('operator-1', { roleIds: ['role-1'] }, makeOperator())
    ).rejects.toMatchObject({
      status: 403,
      code: 'ROLE_ASSIGNMENT_FORBIDDEN'
    })

    expect(transactionMock).toHaveBeenCalledTimes(1)
    expect(userQuery.for).toHaveBeenCalledWith('update')
    expect(roleQuery.for).toHaveBeenCalledWith('update')
    expect(userQuery.for.mock.invocationCallOrder[0]).toBeLessThan(
      roleQuery.for.mock.invocationCallOrder[0]!
    )
    expect(selectMock).not.toHaveBeenCalled()
    expect(txUpdateMock).not.toHaveBeenCalled()
  })

  it('更新用户时允许非超管提交与自己现有角色集合完全一致的角色', async () => {
    findUserMock.mockResolvedValue(existingUser({ id: 'operator-1' }))
    mockLockedUser({ id: 'operator-1' })
    mockAssignedRole('viewer', 3n)
    txSelectMock
      .mockReturnValueOnce(queryReturning([{ roleId: 'role-1' }]))
      .mockReturnValueOnce(queryReturning([]))
      .mockReturnValueOnce(queryReturning([]))
    const reachedTransaction = new Error('reached transaction')
    transactionMock.mockImplementationOnce(async (callback) => {
      await callback(makeTx())
      throw reachedTransaction
    })

    await expect(updateUser('operator-1', { roleIds: ['role-1'] }, makeOperator())).rejects.toBe(
      reachedTransaction
    )
  })

  it('更新用户时拒绝非超管摘除目标已有的 super_admin 绑定', async () => {
    findUserMock.mockResolvedValue(existingUser())
    const userQuery = mockLockedUser()
    txSelectMock.mockReturnValueOnce(queryReturning([{ userId: 'user-2' }]))

    await expect(updateUser('user-2', { roleIds: [] }, makeOperator())).rejects.toMatchObject({
      status: 403,
      code: 'ROLE_ASSIGNMENT_FORBIDDEN'
    })

    expect(transactionMock).toHaveBeenCalledTimes(1)
    expect(userQuery.for).toHaveBeenCalledWith('update')
    expect(selectMock).not.toHaveBeenCalled()
    expect(txUpdateMock).not.toHaveBeenCalled()
  })

  it('更新用户时拒绝非超管给其他用户分配 super_admin', async () => {
    findUserMock.mockResolvedValue(existingUser())
    const userQuery = mockLockedUser()
    const { roleQuery } = mockAssignedRole('super_admin', -1n, 'role-super')
    txSelectMock.mockReturnValueOnce(queryReturning([]))

    await expect(
      updateUser(
        'user-2',
        { roleIds: ['role-super'] },
        makeOperator({ permissions: '9223372036854775807' })
      )
    ).rejects.toMatchObject({
      status: 403,
      code: 'ROLE_ASSIGNMENT_FORBIDDEN'
    })

    expect(transactionMock).toHaveBeenCalledTimes(1)
    expect(userQuery.for).toHaveBeenCalledWith('update')
    expect(roleQuery.for).toHaveBeenCalledWith('update')
    expect(selectMock).not.toHaveBeenCalled()
    expect(txUpdateMock).not.toHaveBeenCalled()
  })

  it('权限子集内的更新可以进入事务', async () => {
    findUserMock.mockResolvedValue(existingUser())
    const userQuery = mockLockedUser()
    const { roleQuery } = mockAssignedRole('viewer', 3n)
    txSelectMock
      .mockReturnValueOnce(queryReturning([]))
      .mockReturnValueOnce(queryReturning([]))
      .mockReturnValueOnce(queryReturning([]))
    const reachedTransaction = new Error('reached transaction')
    transactionMock.mockImplementationOnce(async (callback) => {
      await callback(makeTx())
      throw reachedTransaction
    })

    await expect(updateUser('user-2', { roleIds: ['role-1'] }, makeOperator())).rejects.toBe(
      reachedTransaction
    )

    expect(userQuery.for).toHaveBeenCalledWith('update')
    expect(roleQuery.for).toHaveBeenCalledWith('update')
    expect(selectMock).not.toHaveBeenCalled()
    expect(txUpdateMock).toHaveBeenCalledTimes(1)
  })

  it('保留最后超管保护：超管摘除最后一个 super_admin 绑定仍被拒绝', async () => {
    findUserMock.mockResolvedValue(existingUser())
    const userQuery = mockLockedUser()
    txSelectMock
      .mockReturnValueOnce(queryReturning([{ userId: 'user-2' }]))
      .mockReturnValueOnce(queryReturning([{ userId: 'user-2' }]))
      .mockReturnValueOnce(queryReturning([]))
      .mockReturnValueOnce(queryReturning([]))

    await expect(
      updateUser(
        'user-2',
        { roleIds: [] },
        makeOperator({
          roles: ['super_admin'],
          permissions: '9223372036854775807'
        })
      )
    ).rejects.toMatchObject({
      status: 403,
      code: 'SUPER_ADMIN_LAST_PROTECTED'
    })

    expect(userQuery.for).toHaveBeenCalledWith('update')
    expect(selectMock).not.toHaveBeenCalled()
    expect(txUpdateMock).not.toHaveBeenCalled()
  })
})
