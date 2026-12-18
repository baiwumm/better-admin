import type { DeptTreeNode } from '#lib/api-types.js';
import type { Node } from '@xyflow/svelte';

/** 组织架构图谱节点 data（与 React 端 DeptNodeData 同构） */
export type DeptNodeData = {
	dept: DeptTreeNode;
	/** 直接下级组织数（折叠时按钮展示 +N，底部行展示归属） */
	childCount: number;
	isCollapsed: boolean;
	/** 有下级组织才显示折叠按钮 */
	expandable: boolean;
	onToggle: (id: string) => void;
};

export type DeptChartNodeType = Node<DeptNodeData, 'dept'>;
