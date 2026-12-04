/** Nuxt 页面组件名映射的持久化上限；正常标签上限为 16，预留历史数据与并发余量。 */
export const MAX_COMPONENT_NAME_CACHE = 200

/** 过滤非法持久化数据，仅保留字符串路径与字符串组件名。 */
export function normalizeComponentNames(value: unknown): Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {}
  }

  return Object.fromEntries(
    Object.entries(value).filter(
      (entry): entry is [string, string] =>
        typeof entry[0] === 'string' && typeof entry[1] === 'string'
    )
  )
}

/** 按最近访问顺序保留末尾条目，避免历史映射无限增长。 */
export function limitComponentNames(
  names: Readonly<Record<string, string>>,
  maxEntries = MAX_COMPONENT_NAME_CACHE
): Record<string, string> {
  return Object.fromEntries(Object.entries(names).slice(-maxEntries))
}

/** 标签关闭后裁剪无对应路径的映射；当前路由由调用方一并传入allowedPaths。 */
export function pruneComponentNames(
  names: Readonly<Record<string, string>>,
  allowedPaths: Iterable<string>
): Record<string, string> {
  const allowed = new Set(allowedPaths)

  return Object.fromEntries(
    Object.entries(names).filter(([path]) => allowed.has(path))
  )
}

/** 记录最近访问的页面组件名；已有条目移到末尾以维护 LRU 顺序。 */
export function rememberComponentName(
  names: Readonly<Record<string, string>>,
  path: string,
  name: string
): Record<string, string> {
  const next = Object.fromEntries(
    Object.entries(names).filter(([key]) => key !== path)
  )
  next[path] = name

  return limitComponentNames(next)
}
