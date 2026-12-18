import { describe, expect, it } from 'vitest';
import type { DeptTreeNode } from '#lib/api-types.js';

import {
	CHART_NODE_HEIGHT,
	CHART_NODE_WIDTH,
	collectDefaultCollapsed,
	filterVisibleTree,
	layoutDeptForest
} from '../org-chart-layout';

function node(id: string, children: DeptTreeNode[] = []): DeptTreeNode {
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
		children
	};
}

describe('org-chart-layout', () => {
	it('叶子节点占单节点宽，坐标原点起算', () => {
		const positions = layoutDeptForest([node('leaf')]);

		expect(positions.get('leaf')).toEqual({ x: 0, y: 0 });
	});

	it('父节点居中于子树 span，子节点按 36 间距排布且 y 随层级递增', () => {
		const tree = node('root', [node('c1'), node('c2')]);
		const positions = layoutDeptForest([tree]);
		// 子树总宽 = 240 + 36 + 240 = 516；父节点 x = (516 - 240) / 2 = 138
		const expectedParentX = (CHART_NODE_WIDTH * 2 + 36 - CHART_NODE_WIDTH) / 2;

		expect(positions.get('root')).toEqual({ x: expectedParentX, y: 0 });
		expect(positions.get('c1')).toEqual({ x: 0, y: CHART_NODE_HEIGHT + 100 });
		expect(positions.get('c2')).toEqual({
			x: CHART_NODE_WIDTH + 36,
			y: CHART_NODE_HEIGHT + 100
		});
	});

	it('多根节点按「子树宽 + 64 根间距」依次排布', () => {
		const first = node('first', [node('f1'), node('f2')]);
		const second = node('second');
		const positions = layoutDeptForest([first, second]);

		expect(positions.get('second')?.x).toBe(CHART_NODE_WIDTH * 2 + 36 + 64);
	});

	it('collectDefaultCollapsed 仅收录深度 ≥ 1 的节点', () => {
		const tree = [node('root', [node('child', [node('grandchild')])])];
		const collapsed = collectDefaultCollapsed(tree);

		expect(collapsed.has('root')).toBe(false);
		expect(collapsed.has('child')).toBe(true);
		expect(collapsed.has('grandchild')).toBe(true);
	});

	it('filterVisibleTree 剪掉收起节点的整个子树', () => {
		const tree = [node('root', [node('a', [node('a1')]), node('b')])];
		const visible = filterVisibleTree(tree, new Set(['a']));

		expect(visible[0]?.children.map((c) => c.id)).toEqual(['a', 'b']);
		expect(visible[0]?.children[0]?.children).toEqual([]);
	});

	it('filterVisibleTree 未收起的子树递归保留', () => {
		const tree = [node('root', [node('a', [node('a1')])])];
		const visible = filterVisibleTree(tree, new Set());

		expect(visible[0]?.children[0]?.children.map((c) => c.id)).toEqual(['a1']);
	});
});
