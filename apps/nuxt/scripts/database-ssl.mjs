/** 与 server/db/ssl.ts 同口径，供独立 Node 脚本使用。 */
export function resolveDatabaseSslConfig(env = process.env) {
  const rawReject = env.DATABASE_SSL_REJECT_UNAUTHORIZED?.trim()

  if (
    rawReject !== undefined
    && rawReject !== ''
    && rawReject !== 'true'
    && rawReject !== 'false'
  ) {
    throw new Error('DATABASE_SSL_REJECT_UNAUTHORIZED 仅允许 true 或 false。')
  }

  const rawCa = env.DATABASE_SSL_CA_CERT?.replace(/\\n/g, '\n').trim()
  if (
    rawCa
    && (!rawCa.includes('-----BEGIN CERTIFICATE-----')
      || !rawCa.includes('-----END CERTIFICATE-----'))
  ) {
    throw new Error('DATABASE_SSL_CA_CERT 必须是 PEM 格式证书。')
  }

  if (rawCa
    && rawReject === 'false') {
    throw new Error(
      'DATABASE_SSL_CA_CERT 不能与 DATABASE_SSL_REJECT_UNAUTHORIZED=false 同时使用。'
    )
  }

  return {
    rejectUnauthorized: rawReject === 'true'
      || Boolean(rawCa),
    ...(rawCa ? { ca: rawCa } : {})
  }
}
