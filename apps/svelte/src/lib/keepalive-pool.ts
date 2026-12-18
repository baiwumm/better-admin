/**
 * 页面保活池纯函数（对齐 React 端 lib/keepalive-pool.ts）：
 * - permanent：菜单 keepAlive=true 的页面，仅当标签仍打开时保留；
 * - transient：普通页面只为当前显示服务，导航提交时清理；
 * - 池上限 MAX_POOL_SIZE = 10，超限按池数组插入序淘汰最早可淘汰项。
 */
export const MAX_POOL_SIZE = 10;

export type PoolEntry = { path: string; permanent: boolean };

export function makePoolEntry(path: string, keepAlivePaths: ReadonlySet<string>): PoolEntry {
	return { path, permanent: keepAlivePaths.has(path) };
}

function sameEntries(a: PoolEntry[], b: PoolEntry[]): boolean {
	return (
		a.length === b.length &&
		a.every(
			(entry, index) => entry.path === b[index].path && entry.permanent === b[index].permanent
		)
	);
}

function trimPool(entries: PoolEntry[], displayedPath: string, pathname: string): PoolEntry[] {
	let warned = false;

	while (entries.length > MAX_POOL_SIZE) {
		const index = entries.findIndex(
			(entry) => !entry.permanent && entry.path !== displayedPath && entry.path !== pathname
		);

		if (index < 0) break;

		entries.splice(index, 1);
	}

	while (entries.length > MAX_POOL_SIZE) {
		const index = entries.findIndex(
			(entry) => entry.permanent && entry.path !== displayedPath && entry.path !== pathname
		);

		if (index < 0) break;

		entries.splice(index, 1);

		if (!warned) {
			warned = true;
		}
	}

	return entries;
}

export function registerDisplayed(
	pool: PoolEntry[],
	displayedPath: string,
	pathname: string,
	keepAlivePaths: ReadonlySet<string>
): PoolEntry[] {
	const exists = pool.some((entry) => entry.path === displayedPath);
	const next = exists ? [...pool] : [...pool, makePoolEntry(displayedPath, keepAlivePaths)];

	trimPool(next, displayedPath, pathname);

	return sameEntries(pool, next) ? pool : next;
}

export function commitNavigation(
	pool: PoolEntry[],
	pathname: string,
	keepAlivePaths: ReadonlySet<string>,
	openedTabs: ReadonlySet<string>
): PoolEntry[] {
	const next = pool.filter(
		(entry) => entry.path === pathname || (entry.permanent && openedTabs.has(entry.path))
	);

	if (!next.some((entry) => entry.path === pathname)) {
		next.push(makePoolEntry(pathname, keepAlivePaths));
	}

	return sameEntries(pool, next) ? pool : next;
}

export function reconcileWithTabs(
	pool: PoolEntry[],
	openedTabs: ReadonlySet<string>,
	displayedPath: string,
	keepAlivePaths: ReadonlySet<string>
): PoolEntry[] {
	let changed = false;
	const next: PoolEntry[] = [];

	for (const entry of pool) {
		const isOpen = openedTabs.has(entry.path);

		if (entry.permanent && !isOpen && entry.path !== displayedPath) {
			changed = true;
			continue;
		}

		if (!entry.permanent && isOpen && keepAlivePaths.has(entry.path)) {
			next.push({ path: entry.path, permanent: true });
			changed = true;
			continue;
		}

		next.push(entry);
	}

	if (!changed) return pool;

	return sameEntries(pool, next) ? pool : next;
}

export { sameEntries };
