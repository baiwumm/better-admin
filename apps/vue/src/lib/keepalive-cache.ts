/** KeepAlive 路径缓存治理：宿主组件映射只保留仍打开的标签与当前路由。 */
export function prunePathCache<T>(
  cache: Map<string, T>,
  allowedPaths: Iterable<string>,
): boolean {
  const allowed = new Set(allowedPaths);
  let changed = false;

  for (const path of cache.keys()) {
    if (allowed.has(path)) continue;

    cache.delete(path);
    changed = true;
  }

  return changed;
}
