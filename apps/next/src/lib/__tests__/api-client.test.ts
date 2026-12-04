import { afterEach, describe, expect, it, vi } from "vitest";

import { ApiClientError, fetchApiRaw } from "../api-client";
import { serverFetchRaw } from "../server-fetch";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ cookies: vi.fn() }));

afterEach(() => {
  vi.unstubAllGlobals();
});

function mockFetchResponse(response: Response): void {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(response));
}

async function captureError(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }

  throw new Error("预期请求失败，但实际成功");
}

describe("Next API 响应解析", () => {
  it("浏览器端非 JSON 错误响应归一为 ApiClientError", async () => {
    mockFetchResponse(
      new Response("<html>Bad Gateway</html>", {
        status: 502,
        headers: { "Content-Type": "text/html" },
      }),
    );

    const error = await captureError(fetchApiRaw("/users", { auth: false }));

    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({
      status: 502,
      code: undefined,
      message: "请求失败（502）",
    });
  });

  it("浏览器端非 JSON 成功响应归一为 502 BAD_ENVELOPE", async () => {
    mockFetchResponse(
      new Response("<html>Unexpected page</html>", {
        status: 200,
        headers: { "Content-Type": "text/html" },
      }),
    );

    const error = await captureError(fetchApiRaw("/users", { auth: false }));

    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({
      status: 502,
      code: "BAD_ENVELOPE",
      message: "服务响应格式异常，请稍后重试",
    });
  });

  it("serverFetch 非 JSON 错误响应归一为 ApiClientError", async () => {
    mockFetchResponse(
      new Response("<html>Bad Gateway</html>", {
        status: 502,
        headers: { "Content-Type": "text/html" },
      }),
    );

    const error = await captureError(serverFetchRaw("/users", { auth: false }));

    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({
      status: 502,
      code: undefined,
      message: "请求失败（502）",
    });
  });

  it("serverFetch 非 JSON 成功响应归一为 502 BAD_ENVELOPE", async () => {
    mockFetchResponse(
      new Response("<html>Unexpected page</html>", {
        status: 200,
        headers: { "Content-Type": "text/html" },
      }),
    );

    const error = await captureError(serverFetchRaw("/users", { auth: false }));

    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({
      status: 502,
      code: "BAD_ENVELOPE",
      message: "服务响应格式异常，请稍后重试",
    });
  });

  it("请求封装透传合并后的取消/超时 signal", async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ data: { id: "u-1" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    vi.stubGlobal("fetch", fetchMock);
    const controller = new AbortController();

    await fetchApiRaw("/users", { auth: false, signal: controller.signal });

    const init = fetchMock.mock.calls[0]?.[1] as RequestInit;

    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.signal).not.toBe(controller.signal);
    controller.abort();
    expect(init.signal?.aborted).toBe(true);
  });

  it("合法成功信封继续返回 data", async () => {
    mockFetchResponse(
      new Response(JSON.stringify({ data: { id: "u-1" } }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );

    await expect(fetchApiRaw("/users", { auth: false })).resolves.toEqual({
      data: { id: "u-1" },
    });
  });
});
