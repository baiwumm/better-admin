import type { NextRequest, NextResponse } from "next/server";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "../route";

import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from "@/lib/auth-cookies";
import { getAuthUser } from "@/lib/server/auth/request-auth";
import { logout } from "@/lib/server/auth/session";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/auth/request-auth", () => ({ getAuthUser: vi.fn() }));
vi.mock("@/lib/server/auth/session", () => ({ logout: vi.fn() }));
vi.mock("@/lib/server/route-helpers", async () => {
  const { NextResponse } = await import("next/server");

  return {
    jsonError: (status: number, code: string, message: string) =>
      NextResponse.json({ code, message }, { status }),
    jsonNoContent: () => new NextResponse(null, { status: 204 }),
    handleRouteError: vi.fn(async () =>
      NextResponse.json(
        { code: "INTERNAL_ERROR", message: "服务器内部错误" },
        { status: 500 },
      ),
    ),
  };
});

function makeRequest(
  cookies: Record<string, string> = {},
  body: unknown = {},
): NextRequest {
  return {
    json: vi.fn().mockResolvedValue(body),
    cookies: {
      get: (name: string) =>
        name in cookies ? { value: cookies[name] } : undefined,
    },
    headers: { get: () => null },
  } as unknown as NextRequest;
}

function expectCookiesCleared(response: NextResponse): void {
  const responseCookies = response.cookies.getAll();
  const names = responseCookies.map((cookie) => cookie.name);

  expect(names).toEqual(
    expect.arrayContaining([ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE]),
  );

  for (const cookie of responseCookies) {
    expect(cookie.value).toBe("");
    expect(cookie.maxAge).toBe(0);
  }
}

describe("POST /api/auth/logout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(logout).mockResolvedValue(undefined);
  });

  it("无 access、仅有 refresh Cookie 时返回 401 并清空双令牌 Cookie", async () => {
    vi.mocked(getAuthUser).mockResolvedValue(null);

    const response = await POST(
      makeRequest({ [REFRESH_TOKEN_COOKIE]: "stale-refresh" }),
    );

    expect(response.status).toBe(401);
    expectCookiesCleared(response);
    expect(logout).not.toHaveBeenCalled();
  });

  it("已认证时保持 204 并清空双令牌 Cookie", async () => {
    vi.mocked(getAuthUser).mockResolvedValue({
      id: "u-1",
      username: "alice",
    } as never);

    const response = await POST(
      makeRequest({ [REFRESH_TOKEN_COOKIE]: "refresh-1" }),
    );

    expect(response.status).toBe(204);
    expect(logout).toHaveBeenCalledWith(
      expect.objectContaining({ id: "u-1" }),
      expect.objectContaining({ ip: null, userAgent: null }),
      "refresh-1",
    );
    expectCookiesCleared(response);
  });

  it("异常分支返回 500 时同样清空双令牌 Cookie", async () => {
    vi.mocked(getAuthUser).mockRejectedValue(new Error("boom"));

    const response = await POST(makeRequest());

    expect(response.status).toBe(500);
    expectCookiesCleared(response);
  });
});
