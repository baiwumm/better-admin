// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  decodeTokenExp,
  signToken,
  verifyToken
} from '../auth/tokens'

const payload = {
  sub: 'user-1',
  username: 'admin',
  type: 'access' as const,
  ver: 2
}

describe('auth tokens', () => {
  beforeEach(() => {
    vi.stubEnv('JWT_SECRET', 'access-secret-for-tests-0123456789')
    vi.stubEnv('JWT_REFRESH_SECRET', 'refresh-secret-for-tests-0123456789')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('access token 签发后可验签并保留 claim', async () => {
    const token = await signToken(payload, '1h')

    await expect(verifyToken(token, 'access')).resolves.toMatchObject(payload)
    expect(decodeTokenExp(token)).toBeGreaterThan(Math.floor(Date.now() / 1000))
  })

  it('同秒签发的 refresh token 因 jti 不同而互不相同', async () => {
    const [first, second] = await Promise.all([
      signToken({ ...payload, type: 'refresh', jti: 'jti-1' }, '1h'),
      signToken({ ...payload, type: 'refresh', jti: 'jti-2' }, '1h')
    ])

    expect(first).not.toBe(second)
    await expect(verifyToken(first, 'refresh')).resolves.toMatchObject({
      type: 'refresh',
      jti: 'jti-1'
    })
  })

  it('refresh 密钥为空时回退 JWT_SECRET', async () => {
    vi.stubEnv('JWT_REFRESH_SECRET', '   ')
    const token = await signToken({ ...payload, type: 'refresh' }, '1h')

    await expect(verifyToken(token, 'refresh')).resolves.toMatchObject({
      type: 'refresh'
    })
  })

  it('错误密钥与过期令牌均拒绝', async () => {
    const token = await signToken(payload, '1h')
    vi.stubEnv('JWT_SECRET', 'another-secret-for-tests-0123456789')
    await expect(verifyToken(token, 'access')).rejects.toThrow()

    vi.stubEnv('JWT_SECRET', 'access-secret-for-tests-0123456789')
    const expired = await signToken(payload, -1)
    await expect(verifyToken(expired, 'access')).rejects.toThrow()
  })

  it('JWT_SECRET 不足 32 字节时拒绝签发并提示强度不足', async () => {
    vi.stubEnv('JWT_SECRET', 'a'.repeat(31))

    await expect(signToken(payload, '1h')).rejects.toThrow(/JWT_SECRET 强度不足/)
  })

  it('refresh 回退 JWT_SECRET 时校验最终值强度', async () => {
    vi.stubEnv('JWT_REFRESH_SECRET', '')
    vi.stubEnv('JWT_SECRET', 'a'.repeat(31))

    await expect(
      signToken({ ...payload, type: 'refresh' }, '1h')
    ).rejects.toThrow(/JWT_SECRET 强度不足/)
  })
})
