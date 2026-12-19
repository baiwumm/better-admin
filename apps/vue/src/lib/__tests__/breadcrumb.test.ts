import { describe, expect, it } from "vitest";

import { resolveMetaBreadcrumbs } from "../breadcrumb";

describe("resolveMetaBreadcrumbs", () => {
  it("parentTitle + title 输出两级面包屑", () => {
    expect(
      resolveMetaBreadcrumbs({
        title: "春季安全培训",
        parentTitle: "公告详情",
      }),
    ).toEqual([{ label: "公告详情" }, { label: "春季安全培训" }]);
  });

  it("仅有 title 时输出单级", () => {
    expect(resolveMetaBreadcrumbs({ title: "春季安全培训" })).toEqual([
      { label: "春季安全培训" },
    ]);
  });

  it("无快照时返回空数组，回退静态标题", () => {
    expect(resolveMetaBreadcrumbs(undefined)).toEqual([]);
    expect(resolveMetaBreadcrumbs({})).toEqual([]);
  });
});
