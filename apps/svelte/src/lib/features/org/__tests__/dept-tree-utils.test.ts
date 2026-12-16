import { describe, expect, it } from 'vitest';
import type { DeptTreeNode } from '#lib/api-types.js';

import {
	buildDeptReorderItems,
	buildDeptSiblingMap,
	buildDeptSortItems,
	buildDeptStepReorderItems,
	collectDeptIds,
	deptLeader,
	findDeptNode
} from '../dept-tree-utils';

function node(id: string, overrides: Partial<DeptTreeNode> = {}): DeptTreeNode {
	return {
		id,
		parentId: null,
		name: id,
		code: null,
		leaderId: null,
		leaderName: null,
		leaderAvatar: null,
		sort: 0,
		status: 'enabled',
		children: [],
		...overrides
	};
}

function sampleTree(): DeptTreeNode[] {
	const root = node('root', {
		children: [
			node('a', { parentId: 'root', children: [node('a1', { parentId: 'a' })] }),
			node('b', { parentId: 'root' }),
			node('c', { parentId: 'root' })
		]
	});
	const second = node('second');

	return [root, second];
}

describe('dept-tree-utils', () => {
	it('collectDeptIds 先序收集全部节点 id', () => {
		expect(collectDeptIds(sampleTree())).toEqual(['root', 'a', 'a1', 'b', 'c', 'second']);
	});

	it('findDeptNode 命中嵌套节点，空值与缺失返回 null', () => {
		const tree = sampleTree();

		expect(findDeptNode(tree, 'a1')?.id).toBe('a1');
		expect(findDeptNode(tree, null)).toBeNull();
		expect(findDeptNode(tree, 'missing')).toBeNull();
	});

	it('buildDeptSiblingMap 记录节点所属兄弟组与父级', () => {
		const map = buildDeptSiblingMap(sampleTree());
		const rootGroup = map.get('root');
		const aGroup = map.get('a');

		expect(rootGroup?.parentId).toBeNull();
		expect(rootGroup?.siblings.map((s) => s.id)).toEqual(['root', 'second']);
		expect(aGroup?.parentId).toBe('root');
		expect(aGroup?.siblings.map((s) => s.id)).toEqual(['a', 'b', 'c']);
		expect(map.get('a1')?.parentId).toBe('a');
	});

	it('buildDeptSortItems 整组重编号：数字越大越靠前', () => {
		const siblings = [node('a'), node('b'), node('c')];

		expect(buildDeptSortItems(siblings, 'p')).toEqual([
			{ id: 'a', parentId: 'p', sort: 2 },
			{ id: 'b', parentId: 'p', sort: 1 },
			{ id: 'c', parentId: 'p', sort: 0 }
		]);
	});

	it('buildDeptReorderItems 把源节点移动到目标位置并重编号', () => {
		const group = { parentId: 'p', siblings: [node('a'), node('b'), node('c')] };

		expect(buildDeptReorderItems(group, 'a', 'b')).toEqual([
			{ id: 'b', parentId: 'p', sort: 2 },
			{ id: 'a', parentId: 'p', sort: 1 },
			{ id: 'c', parentId: 'p', sort: 0 }
		]);
		expect(buildDeptReorderItems(group, 'a', 'a')).toBeNull();
		expect(buildDeptReorderItems(group, 'x', 'a')).toBeNull();
		expect(buildDeptReorderItems(group, 'a', 'x')).toBeNull();
	});

	it('buildDeptStepReorderItems 支持键盘上/下移并在越界时返回 null', () => {
		const group = { parentId: null, siblings: [node('a'), node('b')] };

		expect(buildDeptStepReorderItems(group, 'a', 1)).toEqual([
			{ id: 'b', parentId: null, sort: 1 },
			{ id: 'a', parentId: null, sort: 0 }
		]);
		expect(buildDeptStepReorderItems(group, 'b', -1)).toEqual([
			{ id: 'b', parentId: null, sort: 1 },
			{ id: 'a', parentId: null, sort: 0 }
		]);
		expect(buildDeptStepReorderItems(group, 'a', -1)).toBeNull();
		expect(buildDeptStepReorderItems(group, 'b', 1)).toBeNull();
		expect(buildDeptStepReorderItems(group, 'x', 1)).toBeNull();
	});

	it('deptLeader 未设负责人返回 null，否则复用姓名作 username', () => {
		expect(deptLeader(node('a'))).toBeNull();
		expect(
			deptLeader(node('a', { leaderName: '张三', leaderAvatar: 'https://example.com/a.png' }))
		).toEqual({
			username: '张三',
			displayName: '张三',
			avatar: 'https://example.com/a.png'
		});
	});
});
