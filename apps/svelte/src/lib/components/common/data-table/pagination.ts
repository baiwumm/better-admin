/** 后端契约允许的 pageSize 档位（各列表接口 QueryDTO 一致） */
export const PAGE_SIZE_OPTIONS = [10, 20, 30, 40, 50] as const;

/**
 * 生成带省略号的页码序列：
 * 总页数 ≤ 7 全量展示；否则固定 1 与末页，窗口为当前页 ±1，空隙以省略号填充。
 */
export function getPageItems(current: number, total: number): (number | 'ellipsis')[] {
	if (total <= 0) return [1];
	if (total <= 7) {
		return Array.from({ length: total }, (_, i) => i + 1);
	}

	const items: (number | 'ellipsis')[] = [1];
	const start = Math.max(2, current - 1);
	const end = Math.min(total - 1, current + 1);

	if (start > 2) items.push('ellipsis');
	for (let i = start; i <= end; i++) items.push(i);
	if (end < total - 1) items.push('ellipsis');
	items.push(total);

	return items;
}
