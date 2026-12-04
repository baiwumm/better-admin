import { describe, expect, it } from "vitest";

import {
  flattenNoticeScopePages,
  getNextNoticeScopePage,
  NOTICE_SCOPE_PAGE_SIZE,
} from "@/lib/notice-scope-paging";

describe("notice-scope-paging", () => {
  it.each([
    [0, 51, 1],
    [50, 51, 2],
    [100, 101, 3],
    [50, 50, undefined],
    [100, 100, undefined],
    [50, 0, undefined],
  ])("已加载 %i / 共 %i → 下一页 %s", (loaded, total, expected) => {
    expect(getNextNoticeScopePage(loaded, total)).toBe(expected);
  });

  it("第 51+ 条候选不会丢失", () => {
    const first = Array.from({ length: NOTICE_SCOPE_PAGE_SIZE }, (_, i) => i);
    const second = [50, 51];

    expect(
      flattenNoticeScopePages([{ data: first }, { data: second }]),
    ).toHaveLength(52);
    expect(flattenNoticeScopePages(undefined)).toEqual([]);
  });
});
