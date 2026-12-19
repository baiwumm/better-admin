import { describe, expect, it } from "vitest";

import type { NoticeReadStatsPage } from "../read-stats-paging";
import {
  flattenNoticeReadStatsPages,
  getNextNoticeReadStatsPage,
} from "../read-stats-paging";

function createPage(
  page: number,
  total: number,
  pageSize = 10,
): NoticeReadStatsPage {
  return {
    data: Array.from({ length: pageSize }, (_, index) => ({
      userId: `${page}-${index}`,
      username: `user-${page}-${index}`,
      displayName: `用户 ${page}-${index}`,
      avatar: null,
      deptPath: null,
      mainPostName: null,
      employmentStatus: "employed" as const,
      readAt: null,
    })),
    pagination: { page, pageSize, total },
  };
}

describe("getNextNoticeReadStatsPage", () => {
  it("当前页未满最后一页时返回下一页", () => {
    expect(getNextNoticeReadStatsPage(createPage(1, 25))).toBe(2);
  });

  it("当前页恰好铺满总数时结束加载", () => {
    expect(getNextNoticeReadStatsPage(createPage(3, 30))).toBeUndefined();
  });

  it("总数小于页容量时结束加载", () => {
    expect(getNextNoticeReadStatsPage(createPage(1, 4))).toBeUndefined();
  });
});

describe("flattenNoticeReadStatsPages", () => {
  it("按加载顺序拼接已加载页，保留后端排序", () => {
    const first = createPage(1, 25, 2);
    const second = createPage(2, 25, 2);

    expect(
      flattenNoticeReadStatsPages([first, second]).map((entry) => entry.userId),
    ).toEqual(["1-0", "1-1", "2-0", "2-1"]);
  });

  it("未加载任何页时返回空数组", () => {
    expect(flattenNoticeReadStatsPages(undefined)).toEqual([]);
  });
});
