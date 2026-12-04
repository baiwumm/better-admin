import { beforeEach, describe, expect, it, vi } from 'vitest'

import { fetchApi } from '@/lib/api-client'
import { CONSOLE_MENU_NODE, fetchMenus } from '../menu-fetch'

vi.mock('@/lib/api-client', () => ({
  fetchApi: vi.fn()
}))

const mockedFetchApi = vi.mocked(fetchApi)

describe('fetchMenus', () => {
  beforeEach(() => {
    mockedFetchApi.mockReset()
  })

  it('成功时把固定控制台节点合并到最前', async () => {
    const backendMenu = { id: 'users', label: '用户管理' }
    mockedFetchApi.mockResolvedValueOnce([backendMenu])

    await expect(fetchMenus()).resolves.toEqual([CONSOLE_MENU_NODE, backendMenu])
    expect(mockedFetchApi).toHaveBeenCalledWith('/menus')
  })

  it('失败时原样抛错，不伪装成仅控制台的成功结果（M-15）', async () => {
    const error = new Error('menus unavailable')
    mockedFetchApi.mockRejectedValueOnce(error)

    await expect(fetchMenus()).rejects.toBe(error)
  })
})
