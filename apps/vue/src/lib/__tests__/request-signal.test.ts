import { describe, expect, it } from "vitest";

import { createRequestSignal, REQUEST_TIMEOUT_MS } from "../request-signal";

describe("createRequestSignal", () => {
  it("默认业务超时为 30 秒", () => {
    expect(REQUEST_TIMEOUT_MS).toBe(30_000);
  });

  it("调用方取消会中止合并后的信号", () => {
    const controller = new AbortController();
    const signal = createRequestSignal(controller.signal);

    controller.abort();

    expect(signal.aborted).toBe(true);
    expect(signal.reason).toBe(controller.signal.reason);
  });

  it("已取消的调用方信号立即生效", () => {
    const controller = new AbortController();

    controller.abort();

    expect(createRequestSignal(controller.signal).aborted).toBe(true);
  });

  it("超时信号会中止合并后的信号", async () => {
    const signal = createRequestSignal(undefined, 5);

    await new Promise<void>((resolve) => {
      signal.addEventListener("abort", () => resolve(), { once: true });
    });

    expect(signal.aborted).toBe(true);
    expect((signal.reason as { name?: string }).name).toBe("TimeoutError");
  });
});
