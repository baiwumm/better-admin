export interface DatabaseSslConfig {
  rejectUnauthorized: boolean;
  ca?: string;
}

/**
 * 数据库 TLS 配置。
 *
 * 默认保留历史行为以兼容本地 / 自签证书环境；生产可显式开启服务端证书校验。
 * 配置 DATABASE_SSL_CA_CERT 时强制开启校验，避免“传了 CA 却仍未验证”的假加固。
 */
export function resolveDatabaseSslConfig(
  env: Readonly<Record<string, string | undefined>> = process.env,
): DatabaseSslConfig {
  const rawReject = env.DATABASE_SSL_REJECT_UNAUTHORIZED?.trim();

  if (
    rawReject !== undefined &&
    rawReject !== "" &&
    rawReject !== "true" &&
    rawReject !== "false"
  ) {
    throw new Error("DATABASE_SSL_REJECT_UNAUTHORIZED 仅允许 true 或 false。");
  }

  const rawCa = env.DATABASE_SSL_CA_CERT?.replace(/\\n/g, "\n").trim();

  if (
    rawCa &&
    (!rawCa.includes("-----BEGIN CERTIFICATE-----") ||
      !rawCa.includes("-----END CERTIFICATE-----"))
  ) {
    throw new Error("DATABASE_SSL_CA_CERT 必须是 PEM 格式证书。");
  }

  if (rawCa && rawReject === "false") {
    throw new Error(
      "DATABASE_SSL_CA_CERT 不能与 DATABASE_SSL_REJECT_UNAUTHORIZED=false 同时使用。",
    );
  }

  return {
    rejectUnauthorized: rawReject === "true" || Boolean(rawCa),
    ...(rawCa ? { ca: rawCa } : {}),
  };
}
