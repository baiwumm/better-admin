import { describe, expect, it, vi } from "vitest";
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";

vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ NextResponse: {} }));
vi.mock("@/lib/server/auth/tokens", () => ({ verifyToken: vi.fn() }));
vi.mock("@/lib/server/auth/session", () => ({
  loadUserWithPermissions: vi.fn(),
  refresh: vi.fn(),
}));
vi.mock("@/lib/server/auth/cookies", () => ({ setAuthCookies: vi.fn() }));
vi.mock("@/lib/server/menus-service", () => ({
  findMenuTreeWithPaths: vi.fn(),
}));

import { config } from "@/proxy";

function matches(url: string): boolean {
  return unstable_doesMiddlewareMatch({ config, url });
}

describe("proxy matcher", () => {
  it.each([
    "/api",
    "/api/users",
    "/_next/static/chunk.js",
    "/_next/image",
    "/favicon.ico",
    "/favicon.png",
    "/favicon.svg",
    "/favicon_light.png",
    "/favicon-96x96.png",
    "/logo.svg",
    "/logo-dark.png",
    "/apple-touch-icon.png",
    "/web-app-manifest-192x192.png",
    "/web-app-manifest-512x512.png",
    "/site.webmanifest",
    "/fonts/maple-mono-cn-regular.woff2",
    "/playground/next-daily-hot.png",
    "/playground/theme-switch-animation.svg",
  ])("静态资源 %s 不进入 proxy", (url) => {
    expect(matches(url)).toBe(false);
  });

  it.each([
    "/sign-in",
    "/settings/users",
    "/faviconbar",
    "/logo-demo",
    "/apiary",
    "/_nextish",
    "/playground/loaders",
    "/playground/code-block",
    "/playground/count-to/number-flow",
  ])("页面路径 %s 仍进入 proxy", (url) => {
    expect(matches(url)).toBe(true);
  });
});
