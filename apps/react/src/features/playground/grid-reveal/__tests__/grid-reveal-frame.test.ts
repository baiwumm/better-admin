import { describe, expect, it } from "vitest";

import {
  IDLE_FRAME_INTERVAL_MS,
  shouldRenderGridFrame,
} from "../grid-reveal-frame";

const settled = {
  lastRender: 100,
  ready: false,
  target: 0.9,
  eased: 0.9,
  wanted: 0.72,
  split: 0.72,
};

describe("shouldRenderGridFrame", () => {
  it("无图稳态每 83ms 重绘一次", () => {
    const frameMs = Math.ceil(IDLE_FRAME_INTERVAL_MS);

    expect(shouldRenderGridFrame({ ...settled, now: 100 + frameMs - 1 })).toBe(
      false,
    );
    expect(shouldRenderGridFrame({ ...settled, now: 100 + frameMs })).toBe(
      true,
    );
  });

  it("尚未稳态时逐帧绘制", () => {
    expect(shouldRenderGridFrame({ ...settled, now: 101, split: 0.5 })).toBe(
      true,
    );
  });

  it("图片到达后恢复逐帧绘制", () => {
    expect(shouldRenderGridFrame({ ...settled, now: 101, ready: true })).toBe(
      true,
    );
  });

  it("首帧始终绘制", () => {
    expect(shouldRenderGridFrame({ ...settled, now: 1, lastRender: 0 })).toBe(
      true,
    );
  });
});
