import { describe, expect, it } from "vitest";

import { pruneTabPaths } from "@/lib/tabs-model";

describe("pruneTabPaths", () => {
  it("保留菜单路径、固定标签与登录可达动态前缀（H-3）", () => {
    const paths = [
      "/",
      "/settings/users",
      "/org/notices/notice-123",
      "/org/depts",
    ];
    const allowed = new Set(["/", "/settings/users"]);

    expect(pruneTabPaths(paths, allowed, ["/org/notices/"])).toEqual([
      "/",
      "/settings/users",
      "/org/notices/notice-123",
    ]);
  });

  it("未授权路径与形近前缀仍被治理", () => {
    const paths = ["/", "/org/depts", "/org/noticesabc"];

    expect(pruneTabPaths(paths, new Set(["/"]), ["/org/notices/"])).toEqual([
      "/",
    ]);
  });
});
