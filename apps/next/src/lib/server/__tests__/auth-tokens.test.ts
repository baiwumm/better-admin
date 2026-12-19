import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  decodeTokenExp,
  signToken,
  verifyToken,
} from "@/lib/server/auth/tokens";

vi.mock("server-only", () => ({}));

const payload = {
  sub: "user-1",
  username: "admin",
  type: "access" as const,
  ver: 2,
};

// HS256 密钥最小强度为 32 字节（UTF-8）
const ACCESS_SECRET = "access-secret-for-next-tests-0001";
const REFRESH_SECRET = "refresh-secret-for-next-tests-001";
const ALTERNATE_SECRET = "another-secret-for-next-tests-001";

describe("auth tokens", () => {
  beforeEach(() => {
    vi.stubEnv("JWT_SECRET", ACCESS_SECRET);
    vi.stubEnv("JWT_REFRESH_SECRET", REFRESH_SECRET);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("access token 签发后可验签并保留 claim", async () => {
    const token = await signToken(payload, "1h");

    await expect(verifyToken(token, "access")).resolves.toMatchObject(payload);
    expect(decodeTokenExp(token)).toBeGreaterThan(
      Math.floor(Date.now() / 1000),
    );
  });

  it("同秒签发的 refresh token 因 jti 不同而互不相同", async () => {
    const [first, second] = await Promise.all([
      signToken({ ...payload, type: "refresh", jti: "jti-1" }, "1h"),
      signToken({ ...payload, type: "refresh", jti: "jti-2" }, "1h"),
    ]);

    expect(first).not.toBe(second);
    await expect(verifyToken(first, "refresh")).resolves.toMatchObject({
      type: "refresh",
      jti: "jti-1",
    });
  });

  it("refresh 密钥为空时回退 JWT_SECRET", async () => {
    vi.stubEnv("JWT_REFRESH_SECRET", "   ");
    const token = await signToken({ ...payload, type: "refresh" }, "1h");

    await expect(verifyToken(token, "refresh")).resolves.toMatchObject({
      type: "refresh",
    });
  });

  it("错误密钥与过期令牌均拒绝", async () => {
    const token = await signToken(payload, "1h");

    vi.stubEnv("JWT_SECRET", ALTERNATE_SECRET);
    await expect(verifyToken(token, "access")).rejects.toThrow();

    vi.stubEnv("JWT_SECRET", ACCESS_SECRET);
    const expired = await signToken(payload, -1);

    await expect(verifyToken(expired, "access")).rejects.toThrow();
  });

  it("access 密钥不足 32 字节时抛出清晰错误", async () => {
    vi.stubEnv("JWT_SECRET", "short-secret");

    await expect(signToken(payload, "1h")).rejects.toThrow(
      /JWT_SECRET 长度不足：HS256 至少需要 32 字节/,
    );
  });

  it("refresh 显式密钥不足 32 字节时抛出清晰错误", async () => {
    vi.stubEnv("JWT_REFRESH_SECRET", "short-refresh");

    await expect(
      signToken({ ...payload, type: "refresh" }, "1h"),
    ).rejects.toThrow(/JWT_REFRESH_SECRET 长度不足/);
  });

  it("refresh 回退 JWT_SECRET 时校验回退后的最终密钥", async () => {
    vi.stubEnv("JWT_REFRESH_SECRET", "   ");
    vi.stubEnv("JWT_SECRET", "short-fallback");

    await expect(
      signToken({ ...payload, type: "refresh" }, "1h"),
    ).rejects.toThrow(/JWT_SECRET 长度不足/);
  });
});
