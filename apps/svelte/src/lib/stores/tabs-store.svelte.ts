import {
	closeAllTabPaths,
	closeLeftTabPaths,
	closeOtherTabPaths,
	closeRightTabPaths,
	closeTabPaths,
	ensureHomeTab,
	moveTabPath,
	parseStoredTabs,
	pruneTabPaths,
	withOpenedPath,
	type TabMetaSnapshot
} from '#lib/tabs-model.js';

const TABS_STORAGE_KEY = 'better-admin-tabs';

function readStored(): { paths: string[]; meta: Record<string, TabMetaSnapshot> } {
	if (typeof window === 'undefined') return { paths: [], meta: {} };

	try {
		return parseStoredTabs(window.sessionStorage.getItem(TABS_STORAGE_KEY));
	} catch {
		return { paths: [], meta: {} };
	}
}

function writeStored(paths: string[], meta: Record<string, TabMetaSnapshot>): void {
	if (typeof window === 'undefined') return;

	try {
		window.sessionStorage.setItem(TABS_STORAGE_KEY, JSON.stringify({ paths, meta }));
	} catch {
		// 会话存储不可用时静默降级
	}
}

/**
 * 多标签页 store（Svelte 5 runes，对齐 React tabs-store）：
 * - paths / meta 持久化到 sessionStorage（key `better-admin-tabs`）；
 * - refreshSeq 不持久化，仅用于触发标签刷新重挂载；
 * - 标题快照由布局层按菜单实时标题写入（语言切换时 clearTabsCache）。
 */
class TabsStore {
	paths = $state<string[]>([]);
	meta = $state<Record<string, TabMetaSnapshot>>({});
	refreshSeq = $state<Record<string, number>>({});

	constructor() {
		const stored = readStored();

		this.paths = ensureHomeTab(stored.paths);
		this.meta = stored.meta;
	}

	private persist() {
		writeStored(this.paths, this.meta);
	}

	openPath = (path: string, currentPath: string) => {
		const next = ensureHomeTab(withOpenedPath(this.paths, path, currentPath));

		if (next !== this.paths) {
			this.paths = next;
			this.persist();
		}
	};

	moveTab = (path: string, targetIndex: number) => {
		const next = moveTabPath(this.paths, path, targetIndex);

		if (next !== this.paths) {
			this.paths = next;
			this.persist();
		}
	};

	private applyClose = (result: { paths: string[]; redirect: string | null }): string | null => {
		if (result.paths !== this.paths) {
			this.paths = result.paths;
			this.persist();
		}

		return result.redirect;
	};

	closePath = (path: string, currentPath: string): string | null =>
		this.applyClose(closeTabPaths(this.paths, path, currentPath));

	closeOthers = (anchorPath: string, currentPath: string): string | null =>
		this.applyClose(closeOtherTabPaths(this.paths, anchorPath, currentPath));

	closeLeft = (anchorPath: string, currentPath: string): string | null =>
		this.applyClose(closeLeftTabPaths(this.paths, anchorPath, currentPath));

	closeRight = (anchorPath: string, currentPath: string): string | null =>
		this.applyClose(closeRightTabPaths(this.paths, anchorPath, currentPath));

	closeAll = (currentPath: string): string | null =>
		this.applyClose(closeAllTabPaths(this.paths, currentPath));

	refreshPath = (path: string) => {
		this.refreshSeq = { ...this.refreshSeq, [path]: (this.refreshSeq[path] ?? 0) + 1 };
	};

	syncMeta = (entries: Record<string, TabMetaSnapshot>) => {
		if (Object.keys(entries).length === 0) return;

		// 仅在快照实际变化时写回，避免菜单刷新 / 语言切换反复触发无意义的状态更新
		const next = { ...this.meta };
		let changed = false;

		for (const [path, snapshot] of Object.entries(entries)) {
			const current = this.meta[path];

			if (
				!current ||
				current.title !== snapshot.title ||
				current.icon !== snapshot.icon ||
				current.parentTitle !== snapshot.parentTitle
			) {
				next[path] = snapshot;
				changed = true;
			}
		}

		if (!changed) return;

		this.meta = next;
		this.persist();
	};

	pruneTabs = (allowedPaths: ReadonlySet<string>, allowPrefixes: readonly string[] = []) => {
		const nextPaths = ensureHomeTab(pruneTabPaths(this.paths, allowedPaths, allowPrefixes));
		const staleKeys = Object.keys(this.meta).filter((key) => !nextPaths.includes(key));

		if (nextPaths === this.paths && staleKeys.length === 0) return;

		if (nextPaths !== this.paths) this.paths = nextPaths;

		if (staleKeys.length > 0) {
			const nextMeta = { ...this.meta };

			for (const key of staleKeys) delete nextMeta[key];

			this.meta = nextMeta;
		}

		this.persist();
	};

	clearTabsCache = () => {
		this.meta = {};
		this.persist();
	};

	resetTabs = () => {
		this.paths = [];
		this.meta = {};
		this.refreshSeq = {};
		writeStored([], {});
	};
}

export const tabsStore = new TabsStore();
