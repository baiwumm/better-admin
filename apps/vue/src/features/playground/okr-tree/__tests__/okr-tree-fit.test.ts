import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { scheduleActiveDoubleRaf } from "../okr-tree-fit";

let rafId = 0;
const rafCallbacks = new Map<number, FrameRequestCallback>();

function runNextFrame(): void {
  const callbacks = [...rafCallbacks.values()];

  rafCallbacks.clear();

  for (const callback of callbacks) callback(0);
}

describe("scheduleActiveDoubleRaf", () => {
  beforeEach(() => {
    rafId = 0;
    rafCallbacks.clear();
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      rafId += 1;
      rafCallbacks.set(rafId, callback);

      return rafId;
    });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => {
      rafCallbacks.delete(id);
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("页面保持活跃时在第二帧执行回调", () => {
    const callback = vi.fn();

    scheduleActiveDoubleRaf(() => true, callback);
    runNextFrame();
    expect(callback).not.toHaveBeenCalled();

    runNextFrame();
    expect(callback).toHaveBeenCalledOnce();
  });

  it("第二帧前失活时跳过回调", () => {
    const callback = vi.fn();
    let active = true;

    scheduleActiveDoubleRaf(() => active, callback);
    runNextFrame();
    active = false;
    runNextFrame();

    expect(callback).not.toHaveBeenCalled();
  });

  it("取消后不再执行回调", () => {
    const callback = vi.fn();
    const cancel = scheduleActiveDoubleRaf(() => true, callback);

    cancel();
    runNextFrame();
    runNextFrame();

    expect(callback).not.toHaveBeenCalled();
  });
});
