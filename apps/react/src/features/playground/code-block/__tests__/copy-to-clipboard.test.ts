import { afterEach, describe, expect, it, vi } from "vitest";

import { copyTextToClipboard } from "../copy-to-clipboard";

describe("copyTextToClipboard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("Clipboard API 可用时复制成功", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);

    vi.stubGlobal("navigator", { clipboard: { writeText } });

    await expect(copyTextToClipboard("const ok = true")).resolves.toBe(true);
    expect(writeText).toHaveBeenCalledWith("const ok = true");
  });

  it("Clipboard API 拒绝时返回失败而不抛出", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));

    vi.stubGlobal("navigator", { clipboard: { writeText } });

    await expect(copyTextToClipboard("secret")).resolves.toBe(false);
  });
});
