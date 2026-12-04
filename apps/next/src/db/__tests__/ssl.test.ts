import { describe, expect, it } from "vitest";

import { resolveDatabaseSslConfig } from "../ssl";

const CA = "-----BEGIN CERTIFICATE-----\nTEST\n-----END CERTIFICATE-----";

describe("数据库 TLS 配置", () => {
  it("默认保留兼容模式", () => {
    expect(resolveDatabaseSslConfig({})).toEqual({ rejectUnauthorized: false });
  });

  it("显式 true 使用系统信任链校验", () => {
    expect(
      resolveDatabaseSslConfig({ DATABASE_SSL_REJECT_UNAUTHORIZED: "true" }),
    ).toEqual({ rejectUnauthorized: true });
  });

  it("配置 CA 后强制校验并还原转义换行", () => {
    expect(
      resolveDatabaseSslConfig({
        DATABASE_SSL_CA_CERT: CA.replace(/\n/g, "\\n"),
      }),
    ).toEqual({ rejectUnauthorized: true, ca: CA });
  });

  it("非法布尔值与 CA / false 冲突会显式失败", () => {
    expect(() =>
      resolveDatabaseSslConfig({ DATABASE_SSL_REJECT_UNAUTHORIZED: "yes" }),
    ).toThrow("仅允许 true 或 false");
    expect(() =>
      resolveDatabaseSslConfig({
        DATABASE_SSL_CA_CERT: CA,
        DATABASE_SSL_REJECT_UNAUTHORIZED: "false",
      }),
    ).toThrow("不能与");
  });

  it("拒绝非 PEM 证书", () => {
    expect(() =>
      resolveDatabaseSslConfig({ DATABASE_SSL_CA_CERT: "secret" }),
    ).toThrow("PEM 格式证书");
  });
});
