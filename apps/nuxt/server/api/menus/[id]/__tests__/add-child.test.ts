import { beforeEach, describe, expect, it, vi } from 'vitest'

import { addChildMenu } from '../../../../lib/menus-service'

const globalsMock = vi.hoisted(() => ({
  readBody: vi.fn(),
  getRouterParam: vi.fn(() => 'parent-1')
}))

vi.mock('../../../../lib/route-auth', () => ({
  requireAuthUser: vi.fn().mockResolvedValue({ id: 'user-1' })
}))
vi.mock('../../../../lib/menus-service', () => ({
  addChildMenu: vi.fn()
}))
vi.mock('../../../../lib/route-helpers', () => ({
  jsonOk: (data: unknown) =>
    new Response(JSON.stringify({ data }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    }),
  handleRouteError: (
    _event: unknown,
    error: { status?: number, code?: string, message?: string }
  ) =>
    new Response(
      JSON.stringify({
        code: error.code ?? 'INTERNAL_ERROR',
        message: error.message ?? '服务器内部错误'
      }),
      {
        status: error.status ?? 500,
        headers: { 'Content-Type': 'application/json' }
      }
    )
}))

vi.stubGlobal('defineEventHandler', (fn: unknown) => fn)
vi.stubGlobal('readBody', globalsMock.readBody)
vi.stubGlobal('getRouterParam', globalsMock.getRouterParam)

type RouteHandler = (event: Record<string, unknown>) => Promise<Response>
const { default: handlerModule } = await import('../add-child.post')
const invoke = handlerModule as unknown as RouteHandler

const validBody = {
  label: '排序子级',
  icon: 'dot',
  to: '/contract-child-unit',
  permissions: '0'
}

describe('POST /api/menus/:id/add-child sort 校验', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    globalsMock.getRouterParam.mockReturnValue('parent-1')
    vi.mocked(addChildMenu).mockResolvedValue({
      id: 'child-1'
    } as unknown as Awaited<ReturnType<typeof addChildMenu>>)
  })

  it.each([-1, 1.5])('sort=%s 非非负整数时返回 400 且不调用 service', async (sort) => {
    // 父 ID 故意给不存在的值，确认 sort 校验先于父菜单 404（与 Nest / Java 一致）
    globalsMock.readBody.mockResolvedValue({ ...validBody, sort })
    globalsMock.getRouterParam.mockReturnValue('nonexistent-parent')

    const response = await invoke({})

    expect(response.status).toBe(400)
    expect(await response.json()).toMatchObject({
      code: 'VALIDATION_ERROR'
    })
    expect(addChildMenu).not.toHaveBeenCalled()
  })

  it.each([undefined, 0, 3])('sort=%s 合法时透传 addChildMenu', async (sort) => {
    const payload: Record<string, unknown> = { ...validBody }
    if (sort !== undefined) payload.sort = sort
    globalsMock.readBody.mockResolvedValue(payload)

    const response = await invoke({})

    expect(response.status).toBe(200)
    expect(addChildMenu).toHaveBeenCalledWith(
      'parent-1',
      expect.objectContaining({ sort }),
      'user-1'
    )
  })
})
