import type { AuthUser } from "@/lib/api-types";
import type { NextRequest, NextResponse } from "next/server";

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/auth/tokens", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/server/auth/tokens")>();

  return {
    ...actual,
    verifyToken: vi.fn(),
    // Cookie 写入按刚签发的 exp 计算 maxAge；测试令牌是字面量，直接给未来时间
    decodeTokenExp: vi.fn(() => Math.floor(Date.now() / 1000) + 3600),
  };
});
vi.mock("@/lib/server/auth/session", () => ({
  loadUserWithPermissions: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("@/lib/server/menus-service", () => ({
  findMenuTreeWithPaths: vi.fn(),
}));

import { proxy } from "@/proxy";
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from "@/lib/auth-cookies";
import { verifyToken } from "@/lib/server/auth/tokens";
import { loadUserWithPermissions, refresh } from "@/lib/server/auth/session";
import { findMenuTreeWithPaths } from "@/lib/server/menus-service";

const USER = { id: "u-1", username: "alice" } as unknown as AuthUser;
const ROTATED = {
  accessToken: "rotated-access",
  refreshToken: "rotated-refresh",
};

function makeRequest(
  pathname: string,
  cookies: Record<string, string> = {},
): NextRequest {
  const url = new URL(pathname, "https://next.better-admin.cc");

  return {
    url: url.toString(),
    nextUrl: { pathname: url.pathname, search: url.search },
    cookies: {
      get: (name: string) =>
        name in cookies ? { value: cookies[name] } : undefined,
    },
  } as unknown as NextRequest;
}

function expectRotatedCookies(response: NextResponse): void {
  expect(response.cookies.get(ACCESS_TOKEN_COOKIE)?.value).toBe(
    ROTATED.accessToken,
  );
  expect(response.cookies.get(REFRESH_TOKEN_COOKIE)?.value).toBe(
    ROTATED.refreshToken,
  );
}

describe("proxy 静默刷新轮换后的 Cookie 回写", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(refresh).mockResolvedValue(ROTATED);
    vi.mocked(verifyToken).mockResolvedValue({
      sub: USER.id,
      username: USER.username,
      type: "access",
      ver: 0,
    });
    vi.mocked(loadUserWithPermissions).mockResolvedValue(USER);
  });

  it("已登录访问 /sign-in 的重定向回写轮换后的双令牌 Cookie", async () => {
    const response = await proxy(
      makeRequest("/sign-in", { [REFRESH_TOKEN_COOKIE]: "old-refresh" }),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://next.better-admin.cc/",
    );
    expectRotatedCookies(response);
  });

  it("菜单 403 重定向同样回写轮换后的双令牌 Cookie", async () => {
    vi.mocked(findMenuTreeWithPaths).mockResolvedValue({
      tree: [],
      allPaths: new Set(["/settings/roles"]),
    });

    const response = await proxy(
      makeRequest("/settings/roles", {
        [REFRESH_TOKEN_COOKIE]: "old-refresh",
      }),
    );

    expect(response.status).toBe(307);
    expect(response.headers.get("location")).toBe(
      "https://next.better-admin.cc/403",
    );
    expectRotatedCookies(response);
  });
});
