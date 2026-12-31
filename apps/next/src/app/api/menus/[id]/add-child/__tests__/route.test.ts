import type { NextRequest } from "next/server";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "../route";

import { addChildMenu } from "@/lib/server/menus-service";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/route-auth", () => ({
  requireAuthUser: vi.fn().mockResolvedValue({ id: "user-1" }),
}));
vi.mock("@/lib/server/menus-service", () => ({
  addChildMenu: vi.fn(),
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

function buildRequest(body: unknown): NextRequest {
  return new Request("http://localhost/api/menus/parent-1/add-child", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  }) as unknown as NextRequest;
}

const validBody = {
  label: "排序子级",
  icon: "dot",
  to: "/contract-child-unit",
  permissions: "0",
};

describe("POST /api/menus/:id/add-child sort 校验", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(addChildMenu).mockResolvedValue({
      id: "child-1",
    } as unknown as Awaited<ReturnType<typeof addChildMenu>>);
  });

  it.each([-1, 1.5])(
    "sort=%s 非非负整数时返回 400 且不调用 service",
    async (sort) => {
      // 父 ID 故意给不存在的值，确认 sort 校验先于父菜单 404（与 Nest / Java 一致）
      const response = await POST(buildRequest({ ...validBody, sort }), {
        params: Promise.resolve({ id: "nonexistent-parent" }),
      });

      expect(response.status).toBe(400);
      expect(await response.json()).toMatchObject({
        code: "VALIDATION_ERROR",
      });
      expect(addChildMenu).not.toHaveBeenCalled();
    },
  );

  it.each([undefined, 0, 3])(
    "sort=%s 合法时透传 addChildMenu",
    async (sort) => {
      const payload: Record<string, unknown> = { ...validBody };

      if (sort !== undefined) payload.sort = sort;

      const response = await POST(buildRequest(payload), {
        params: Promise.resolve({ id: "parent-1" }),
      });

      expect(response.status).toBe(200);
      expect(addChildMenu).toHaveBeenCalledWith(
        "parent-1",
        expect.objectContaining({ sort }),
        "user-1",
      );
    },
  );
});
