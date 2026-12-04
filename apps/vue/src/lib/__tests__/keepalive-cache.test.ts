import { describe, expect, it } from "vitest";

import { prunePathCache } from "@/lib/keepalive-cache";

describe("prunePathCache", () => {
  it("仅保留仍打开的标签与当前路由", () => {
    const cache = new Map([
      ["/", {}],
      ["/org/notices/1", {}],
      ["/org/notices/2", {}],
      ["/settings/users", {}],
    ]);

    expect(
      prunePathCache(cache, ["/", "/org/notices/2", "/settings/users"]),
    ).toBe(true);
    expect([...cache.keys()]).toEqual([
      "/",
      "/org/notices/2",
      "/settings/users",
    ]);
  });

  it("无失效条目时返回 false 且不改变映射", () => {
    const cache = new Map([
      ["/", {}],
      ["/account", {}],
    ]);
    const before = [...cache.entries()];

    expect(prunePathCache(cache, ["/", "/account"])).toBe(false);
    expect([...cache.entries()]).toEqual(before);
  });

  it("标签清空后仅保留当前路由", () => {
    const cache = new Map([
      ["/", {}],
      ["/account", {}],
    ]);

    prunePathCache(cache, ["/account"]);

    expect([...cache.keys()]).toEqual(["/account"]);
  });
});
