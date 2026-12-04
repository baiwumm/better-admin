import { describe, expect, it } from "vitest";

import {
  flattenNoticeReadStatsPages,
  getNextNoticeReadStatsPage,
  type NoticeReadStatsPage,
} from "../read-stats-paging";

function entry(userId: string) {
  return {
    userId,
    displayName: userId,
    username: userId,
    avatar: null,
    deptPath: null,
    mainPostName: null,
    employmentStatus: "employed" as const,
    readAt: null,
  };
}

function page(pageNumber: number, total: number): NoticeReadStatsPage {
  return {
    data: [entry(`u-${pageNumber}-1`), entry(`u-${pageNumber}-2`)],
    pagination: { page: pageNumber, pageSize: 2, total },
  };
}

describe("notice read stats paging", () => {
  it("已加载页按顺序累加，不丢弃上一页", () => {
    expect(flattenNoticeReadStatsPages([page(1, 5), page(2, 5)])).toEqual([
      entry("u-1-1"),
      entry("u-1-2"),
      entry("u-2-1"),
      entry("u-2-2"),
    ]);
  });

  it("仍有数据时返回下一页，恰好满载或末页时停止", () => {
    expect(getNextNoticeReadStatsPage(page(1, 5))).toBe(2);
    expect(getNextNoticeReadStatsPage(page(2, 5))).toBe(3);
    expect(getNextNoticeReadStatsPage(page(3, 5))).toBeUndefined();
    expect(getNextNoticeReadStatsPage(page(1, 2))).toBeUndefined();
  });

  it("无已加载页时返回空数组", () => {
    expect(flattenNoticeReadStatsPages(undefined)).toEqual([]);
  });
});
