import type { TabMetaSnapshot } from "@/lib/tabs-model";

export interface BreadcrumbCrumb {
  label: string;
}

/**
 * 由多标签页 meta 快照解析面包屑（对齐 React 端 app-header 的 tabsMeta 分支）：
 * - title 存在时优先于路由静态标题（动态详情页显示具体标题）；
 * - parentTitle 存在时输出「父级 › 标题」两级结构，否则单级。
 */
export function resolveMetaBreadcrumbs(
  meta: TabMetaSnapshot | undefined,
): BreadcrumbCrumb[] {
  if (!meta?.title) return [];

  return meta.parentTitle
    ? [{ label: meta.parentTitle }, { label: meta.title }]
    : [{ label: meta.title }];
}
