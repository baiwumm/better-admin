import { describe, expect, it } from 'vitest';
import { isDemoElementActive, type DemoActiveNode } from '../demo-active.svelte.js';

function fakeNode(rectCount: number, hasOffsetParent: boolean): DemoActiveNode {
	return {
		getClientRects: () => ({ length: rectCount }) as unknown as DOMRectList,
		offsetParent: hasOffsetParent ? ({} as Element) : null
	};
}

describe('isDemoElementActive', () => {
	it('可见节点为 active', () => {
		expect(isDemoElementActive(fakeNode(1, true))).toBe(true);
	});

	it('display:none（无 client rects）时为 inactive', () => {
		expect(isDemoElementActive(fakeNode(0, true))).toBe(false);
	});

	it('offsetParent 为 null（隐藏或 fixed 祖先）时为 inactive', () => {
		expect(isDemoElementActive(fakeNode(1, false))).toBe(false);
	});
});
