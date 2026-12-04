import type { NoticeReadStatEntry } from "@/lib/api-types";

export const NOTICE_READ_STATS_PAGE_SIZE = 10;

export interface NoticeReadStatsPage {
  data: NoticeReadStatEntry[];
  pagination: {
    page: number;
    pageSize: number;
    total: number;
  };
}

/** 当前页满载且仍有总数时返回下一页，否则结束无限加载。 */
export function getNextNoticeReadStatsPage(
  lastPage: NoticeReadStatsPage,
): number | undefined {
  const { page, pageSize, total } = lastPage.pagination;

  return page * pageSize < total ? page + 1 : undefined;
}

/** 按加载顺序扁平化已加载页，保持后端分页排序。 */
export function flattenNoticeReadStatsPages(
  pages: readonly NoticeReadStatsPage[] | undefined,
): NoticeReadStatEntry[] {
  return pages?.flatMap((page) => page.data) ?? [];
}
