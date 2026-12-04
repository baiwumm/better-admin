/** 公告范围候选分页纯逻辑（与 React 基准同口径，便于独立回归）。 */
export const NOTICE_SCOPE_PAGE_SIZE = 50;

/** 已加载条数 → 下一页；恰好满载或已到末页时返回 undefined。 */
export function getNextNoticeScopePage(
  loadedCount: number,
  total: number,
): number | undefined {
  return loadedCount < total
    ? Math.floor(loadedCount / NOTICE_SCOPE_PAGE_SIZE) + 1
    : undefined;
}

/** 将 useInfiniteQuery 的页数据按顺序扁平化。 */
export function flattenNoticeScopePages<T>(
  pages: readonly { data: T[] }[] | undefined,
): T[] {
  return pages?.flatMap((page) => page.data) ?? [];
}
