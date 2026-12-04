import type { NextRequest } from "next/server";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "../route";

import { updateAccountAvatar } from "@/lib/server/account-service";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/route-auth", () => ({
  requireAuthUser: vi.fn().mockResolvedValue({ id: "user-1" }),
}));
vi.mock("@/lib/server/account-service", () => ({
  updateAccountAvatar: vi.fn(),
  deleteAccountAvatar: vi.fn(),
}));
vi.mock("@/lib/server/route-helpers", () => ({
  jsonOk: (data: unknown) =>
    new Response(JSON.stringify({ data }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }),
  handleRouteError: (error: {
    status?: number;
    code?: string;
    message?: string;
  }) =>
    new Response(
      JSON.stringify({
        code: error.code ?? "INTERNAL_ERROR",
        message: error.message ?? "服务器内部错误",
      }),
      {
        status: error.status ?? 500,
        headers: { "Content-Type": "application/json" },
      },
    ),
}));

describe("POST /api/account/avatar", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("超大文件在 arrayBuffer 前返回 400", async () => {
    const file = new File([new Uint8Array(2 * 1024 * 1024 + 1)], "avatar.png", {
      type: "image/png",
    });
    const arrayBuffer = vi.spyOn(file, "arrayBuffer");
    const request = {
      formData: vi.fn().mockResolvedValue(new Map([["file", file]])),
    } as unknown as Request;

    const response = await POST(request as unknown as NextRequest);

    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({
      code: "AVATAR_FILE_TOO_LARGE",
    });
    expect(arrayBuffer).not.toHaveBeenCalled();
    expect(updateAccountAvatar).not.toHaveBeenCalled();
  });
});
