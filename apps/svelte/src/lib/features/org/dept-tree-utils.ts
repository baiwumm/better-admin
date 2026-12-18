import type { DeptSortItem, DeptTreeNode } from '#lib/api-types.js';
import type { UserInfoUser } from '#lib/user-info.js';

/**
 * 组织树纯逻辑（对齐 React 端 dept-tree.tsx / dept-tree-panel.tsx 的派生算法）：
 * 兄弟组索引、同级重排（数字越大越靠前，整组按新顺序重编号 sort = len - 1 - idx）、
 * 键盘步进移动；与组件解耦，便于单测。
 */
export interface DeptSiblingGroup {
	parentId: string | null;
	siblings: DeptTreeNode[];
}

/** 收集树中全部节点 id（用于「全展开」→ 显式集合切换） */
export function collectDeptIds(nodes: DeptTreeNode[]): string[] {
	const ids: string[] = [];

	const walk = (list: DeptTreeNode[]) => {
		for (const node of list) {
			ids.push(node.id);
			walk(node.children);
		}
	};

	walk(nodes);

	return ids;
}

/** 在树中查找节点（不存在返回 null） */
export function findDeptNode(nodes: DeptTreeNode[], id: string | null): DeptTreeNode | null {
	if (!id) return null;

	for (const node of nodes) {
		if (node.id === id) return node;

		const found = findDeptNode(node.children, id);

		if (found) return found;
	}

	return null;
}

/** 扁平映射：节点 id → 所属兄弟组（parentId + 同级节点数组） */
export function buildDeptSiblingMap(nodes: DeptTreeNode[]): Map<string, DeptSiblingGroup> {
	const map = new Map<string, DeptSiblingGroup>();

	const walk = (list: DeptTreeNode[], parentId: string | null) => {
		for (const node of list) {
			map.set(node.id, { parentId, siblings: list });
			walk(node.children, node.id);
		}
	};

	walk(nodes, null);

	return map;
}

/** 按新顺序整组重编号：数字越大越靠前（第 idx 个的 sort = len - 1 - idx） */
export function buildDeptSortItems(
	siblings: DeptTreeNode[],
	parentId: string | null
): DeptSortItem[] {
	return siblings.map((sibling, idx) => ({
		id: sibling.id,
		parentId,
		sort: siblings.length - 1 - idx
	}));
}

/**
 * 同级拖拽重排：把 fromId 移动到 toId 的位置，返回整组新顺序对应的排序提交项。
 * 无效（未找到 / 同节点）返回 null。
 */
export function buildDeptReorderItems(
	group: DeptSiblingGroup,
	fromId: string,
	toId: string
): DeptSortItem[] | null {
	if (fromId === toId) return null;

	const ids = group.siblings.map((sibling) => sibling.id);
	const from = ids.indexOf(fromId);
	const to = ids.indexOf(toId);

	if (from < 0 || to < 0) return null;

	const next = [...group.siblings];
	const [moved] = next.splice(from, 1);

	next.splice(to, 0, moved);

	return buildDeptSortItems(next, group.parentId);
}

/** 键盘步进移动：上移（step = -1）/ 下移（step = 1），越界返回 null */
export function buildDeptStepReorderItems(
	group: DeptSiblingGroup,
	id: string,
	step: -1 | 1
): DeptSortItem[] | null {
	const ids = group.siblings.map((sibling) => sibling.id);
	const from = ids.indexOf(id);
	const to = from + step;

	if (from < 0 || to < 0 || to >= ids.length) return null;

	const next = [...group.siblings];
	const [moved] = next.splice(from, 1);

	next.splice(to, 0, moved);

	return buildDeptSortItems(next, group.parentId);
}

/**
 * 负责人摘要（UserInfo 入参）：树节点只有姓名与头像，username 复用姓名
 * 使次行与主行相同而不重复展示；未设负责人返回 null。
 */
export function deptLeader(node: DeptTreeNode): UserInfoUser | null {
	return node.leaderName
		? {
				username: node.leaderName,
				displayName: node.leaderName,
				avatar: node.leaderAvatar
			}
		: null;
}
