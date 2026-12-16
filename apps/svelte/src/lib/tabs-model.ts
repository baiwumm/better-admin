/**
 * 多标签页纯函数模型（对齐 React 端 lib/tabs-model.ts，语义逐条一致）：
 * 标签键为 pathname（不含 search/hash）；`/` 为固定控制台标签（不可关闭 / 不可移动）。
 * 无变化时返回原数组引用，供 store 跳过持久化与重渲染。
 */
export const HOME_TAB_PATH = '/';
export const MAX_OPEN_TABS = 16;

export type TabMetaSnapshot = {
	title?: string;
	icon?: string;
	/** 动态详情页的面包屑父级名（普通标签不写） */
	parentTitle?: string;
};

export type TabsMutationResult = {
	paths: string[];
	redirect: string | null;
};

function sameStrings(a: string[], b: string[]): boolean {
	return a.length === b.length && a.every((value, index) => value === b[index]);
}

export function ensureHomeTab(paths: string[]): string[] {
	if (paths.includes(HOME_TAB_PATH)) return paths;

	return [HOME_TAB_PATH, ...paths];
}

export function isPinnedTab(path: string): boolean {
	return path === HOME_TAB_PATH;
}

export function withOpenedPath(paths: string[], nextPath: string, currentPath: string): string[] {
	if (paths.includes(nextPath)) return paths;

	const next = [...paths, nextPath];

	while (next.length > MAX_OPEN_TABS) {
		const victimIndex = next.findIndex(
			(path) => !isPinnedTab(path) && path !== currentPath && path !== nextPath
		);

		if (victimIndex < 0) break;

		next.splice(victimIndex, 1);
	}

	return next;
}

export function moveTabPath(paths: string[], path: string, targetIndex: number): string[] {
	if (isPinnedTab(path)) return paths;

	const from = paths.indexOf(path);

	if (from < 0) return paths;

	const to = Math.min(Math.max(targetIndex, 1), paths.length - 1);

	if (to === from) return paths;

	const next = [...paths];
	const [moved] = next.splice(from, 1);

	next.splice(to, 0, moved);

	return next;
}

function pickFallback(paths: string[], remaining: string[], currentPath: string): string | null {
	const currentIndex = paths.indexOf(currentPath);

	if (currentIndex < 0) return null;

	for (let i = currentIndex + 1; i < paths.length; i++) {
		if (remaining.includes(paths[i])) return paths[i];
	}

	return remaining.length > 0 ? remaining[remaining.length - 1] : null;
}

function removePaths(
	paths: string[],
	targets: Set<string>,
	currentPath: string
): TabsMutationResult {
	if (!paths.some((path) => targets.has(path))) return { paths, redirect: null };

	const remaining = paths.filter((path) => !targets.has(path));
	const redirect = targets.has(currentPath) ? pickFallback(paths, remaining, currentPath) : null;

	return { paths: remaining, redirect };
}

export function closeTabPaths(
	paths: string[],
	targetPath: string,
	currentPath: string
): TabsMutationResult {
	if (isPinnedTab(targetPath) || !paths.includes(targetPath)) return { paths, redirect: null };

	return removePaths(paths, new Set([targetPath]), currentPath);
}

export function closeOtherTabPaths(
	paths: string[],
	anchorPath: string,
	currentPath: string
): TabsMutationResult {
	if (!paths.includes(anchorPath)) return { paths, redirect: null };

	const targets = new Set(paths.filter((path) => path !== anchorPath && !isPinnedTab(path)));

	if (targets.size === 0) return { paths, redirect: null };

	return removePaths(paths, targets, currentPath);
}

export function closeLeftTabPaths(
	paths: string[],
	anchorPath: string,
	currentPath: string
): TabsMutationResult {
	const index = paths.indexOf(anchorPath);

	if (index <= 0) return { paths, redirect: null };
	if (index === 1 && isPinnedTab(paths[0])) return { paths, redirect: null };

	const targets = new Set(paths.slice(0, index).filter((path) => !isPinnedTab(path)));

	if (targets.size === 0) return { paths, redirect: null };

	return removePaths(paths, targets, currentPath);
}

export function closeRightTabPaths(
	paths: string[],
	anchorPath: string,
	currentPath: string
): TabsMutationResult {
	const index = paths.indexOf(anchorPath);

	if (index < 0 || index === paths.length - 1) return { paths, redirect: null };

	const targets = new Set(paths.slice(index + 1).filter((path) => !isPinnedTab(path)));

	if (targets.size === 0) return { paths, redirect: null };

	return removePaths(paths, targets, currentPath);
}

export function closeAllTabPaths(paths: string[], currentPath: string): TabsMutationResult {
	const targets = new Set(paths.filter((path) => !isPinnedTab(path)));

	if (targets.size === 0) return { paths, redirect: null };

	return removePaths(paths, targets, currentPath);
}

export function pruneTabPaths(
	paths: string[],
	allowedPaths: ReadonlySet<string>,
	allowPrefixes: readonly string[] = []
): string[] {
	const kept = paths.filter(
		(path) =>
			allowedPaths.has(path) ||
			isPinnedTab(path) ||
			allowPrefixes.some((prefix) => path.startsWith(prefix))
	);

	return sameStrings(paths, kept) ? paths : kept;
}

export function parseStoredTabs(raw: string | null): {
	paths: string[];
	meta: Record<string, TabMetaSnapshot>;
} {
	if (!raw) return { paths: [], meta: {} };

	let parsed: unknown;

	try {
		parsed = JSON.parse(raw);
	} catch {
		return { paths: [], meta: {} };
	}

	if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
		return { paths: [], meta: {} };
	}

	const record = parsed as { paths?: unknown; meta?: unknown };

	if (!Array.isArray(record.paths)) return { paths: [], meta: {} };

	const seen = new Set<string>();
	const paths: string[] = [];

	for (const item of record.paths) {
		if (typeof item === 'string' && item.startsWith('/') && !seen.has(item)) {
			seen.add(item);
			paths.push(item);
		}
	}

	const meta: Record<string, TabMetaSnapshot> = {};

	if (typeof record.meta === 'object' && record.meta !== null && !Array.isArray(record.meta)) {
		for (const [key, value] of Object.entries(record.meta as Record<string, unknown>)) {
			if (!seen.has(key) || typeof value !== 'object' || value === null) continue;

			const entry = value as { title?: unknown; icon?: unknown };
			const snapshot: TabMetaSnapshot = {};

			if (typeof entry.title === 'string') snapshot.title = entry.title;
			if (typeof entry.icon === 'string') snapshot.icon = entry.icon;
			if (snapshot.title !== undefined || snapshot.icon !== undefined) meta[key] = snapshot;
		}
	}

	return { paths: ensureHomeTab(paths), meta };
}
