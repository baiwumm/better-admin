import { describe, expect, it } from "vitest";

import { ApiClientError, readJsonResponse } from "../api-client";

/** 只实现 readJsonResponse 消费的字段，避免依赖测试环境的全局 Response。 */
function createResponse(text: string, status: number): Response {
  return {
    text: async () => text,
    ok: status >= 200 && status < 300,
    status,
  } as Response;
}

describe("readJsonResponse", () => {
  it("合法 JSON 原样解析", async () => {
    const body = { data: { id: "1" }, pagination: { page: 1 } };

    await expect(
      readJsonResponse(createResponse(JSON.stringify(body), 200)),
    ).resolves.toEqual(body);
  });

  it("HTML 200 视为异常信封：抛 502 BAD_ENVELOPE", async () => {
    const error = await readJsonResponse(
      createResponse("<!doctype html><html></html>", 200),
    ).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({ status: 502, code: "BAD_ENVELOPE" });
  });

  it("HTML 502 按 HTTP 状态抛 requestFailed（不带后端 code）", async () => {
    const error = await readJsonResponse(
      createResponse("<html>Bad Gateway</html>", 502),
    ).catch((reason: unknown) => reason);

    expect(error).toBeInstanceOf(ApiClientError);
    expect(error).toMatchObject({ status: 502, code: undefined });
  });
});
