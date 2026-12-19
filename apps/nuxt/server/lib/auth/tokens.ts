import { SignJWT, jwtVerify, decodeJwt } from 'jose'

/**
 * JWT 双令牌签发/校验（jose，逐字平移自 next/src/lib/server/auth/tokens.ts，
 * 仅移除 "server-only" 导入；与 Nest 端 jsonwebtoken 语义对齐）。
 *
 * 与 Nest 端的差异仅在实现库：
 * - Nest 用 passport-jwt + @nestjs/jwt；Next / Nuxt 用 jose（同为 HS256）；
 * - payload 结构与 claim 语义完全一致：sub / username / type / ver；
 *   refresh 额外带 jti，保证同秒签发与并发轮换的令牌串唯一；
 *   ver = 签发时的 users.token_version，改密码/封禁后旧链路全端失效；
 * - refresh 使用独立 JWT_REFRESH_SECRET，access 使用 JWT_SECRET。
 */

export interface AuthJwtPayload {
  sub: string
  username: string
  type?: 'access' | 'refresh'
  /** 签发时的用户 tokenVersion，与 users.token_version 比对实现全端撤销 */
  ver?: number
  /** 仅 refresh 使用：保证同秒签发与并发轮换的令牌串唯一 */
  jti?: string
}

const TOKEN_ENCODER = new TextEncoder()

/** HS256 最小密钥强度：RFC 7518 要求密钥长度不小于哈希输出长度（32 字节）。 */
const MIN_SECRET_BYTES = 32

/** access / refresh 各自的签名密钥（refresh 缺省回退 JWT_SECRET，对齐 Nest 端）。 */
function tokenSecret(kind: 'access' | 'refresh'): Uint8Array {
  // 空串视为未设置：nest/.env 中 JWT_REFRESH_SECRET 可留空，实际应回退
  // JWT_SECRET——`??` 不会跳过空串，必须用 trim + || 显式回退
  const refreshSecret = process.env.JWT_REFRESH_SECRET?.trim()
  const raw
    = kind === 'refresh'
      ? refreshSecret || process.env.JWT_SECRET
      : process.env.JWT_SECRET
  const value = raw?.trim() ? raw : undefined
  // 报错时点名实际生效的变量：refresh 回退时最终值来自 JWT_SECRET
  const envName
    = kind === 'refresh' && refreshSecret ? 'JWT_REFRESH_SECRET' : 'JWT_SECRET'

  if (kind === 'refresh' && !value) {
    throw new Error(
      'JWT_REFRESH_SECRET（或 JWT_SECRET）环境变量未设置，无法签发/校验 refresh 令牌。'
    )
  }

  if (!value) {
    throw new Error('JWT_SECRET 环境变量未设置，无法签发/校验 access 令牌。')
  }

  const secret = TOKEN_ENCODER.encode(value)

  if (secret.byteLength < MIN_SECRET_BYTES) {
    throw new Error(
      `${envName} 强度不足：HS256 签名密钥至少需要 ${MIN_SECRET_BYTES} 字节`
      + `（当前 ${secret.byteLength} 字节），请更换为更长的随机密钥。`
    )
  }

  return secret
}

/**
 * 签发一个 JWT（HS256）。
 * expiresIn 支持 jsonwebtoken 同款时长字符串（"1h" / "30d"）或秒数。
 */
export async function signToken(
  payload: AuthJwtPayload & { type: 'access' | 'refresh' },
  expiresIn: string | number
): Promise<string> {
  const builder = new SignJWT({
    username: payload.username,
    type: payload.type,
    ver: payload.ver,
    ...(payload.jti !== undefined ? { jti: payload.jti } : {})
  })
    .setProtectedHeader({ alg: 'HS256' })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(expiresIn)

  return builder.sign(tokenSecret(payload.type))
}

/** 校验并解出 JWT 载荷（验签失败/过期均抛错，由调用方转为 401 或静默失败）。 */
export async function verifyToken(
  token: string,
  kind: 'access' | 'refresh'
): Promise<AuthJwtPayload> {
  const { payload } = await jwtVerify(token, tokenSecret(kind))

  // 自签令牌的载荷必含 sub/username/type/ver；jose 的 JWTPayload 将自定义
  // claim 建为可选索引签名，这里经 unknown 收窄
  return payload as unknown as AuthJwtPayload
}

/** 无验签解码（仅用于读取刚签发令牌的 exp 以设置 Cookie maxAge）。 */
export function decodeTokenExp(token: string): number | null {
  const payload = decodeJwt(token)

  return typeof payload.exp === 'number' ? payload.exp : null
}
