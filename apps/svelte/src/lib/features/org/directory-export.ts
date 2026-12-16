import type { DirectoryEntry } from '#lib/api-types.js';
import type { Column } from 'write-excel-file/browser';
import type { DirectoryListParams } from './directory-api.js';
import { fetchDirectory } from './directory-api.js';
import { t } from '#lib/i18n/index.js';

/**
 * 通讯录 Excel 导出（write-excel-file，对齐 React 端 directory-export.ts）。
 *
 * - 库在用户触发导出时才动态 `import()`，不增加通讯录页初始包体积；
 * - 数据获取为「当前筛选条件 → 串行分页请求 → 逐页汇总 → 前端生成 Excel」；
 * - 数据量保护（超限判断前移）：首次请求后优先读 total，超限直接终止；
 *   无 total 时分页过程中累计数量，超过上限立即停止后续请求。
 */
export const DIRECTORY_EXPORT_MAX_ROWS = 10000;

/** 串行分页每页条数（后端分页 DTO 白名单最大值 50；上限内最多 200 次请求） */
const EXPORT_PAGE_SIZE = 50;

/** 超限信号：调用方据此展示「缩小筛选范围」提示 */
export class DirectoryExportLimitError extends Error {
	constructor() {
		super('DIRECTORY_EXPORT_LIMIT_EXCEEDED');
		this.name = 'DirectoryExportLimitError';
	}
}

/* --------------------------- 样式常量（企业级视觉） --------------------------- */

const HEADER_BACKGROUND = '#1677FF';
const HEADER_BORDER = '#1668DC';
const STRIPE_BACKGROUND = '#F5F7FA';
const PLAIN_BACKGROUND = '#FFFFFF';
const BODY_BORDER = '#D9D9D9';
const BODY_TEXT = '#333333';
const STATUS_EMPLOYED_COLOR = '#52c41a';
const STATUS_RESIGNED_COLOR = '#f5222d';
const BODY_ROW_HEIGHT = 22;
const HEADER_ROW_HEIGHT = 26;

const FIELD_DEFS: {
	titleKey: string;
	width: number;
	align: 'left' | 'center';
	isStatus?: boolean;
}[] = [
	{ titleKey: 'features.directory.column.name', width: 14, align: 'left' },
	{ titleKey: 'features.directory.column.username', width: 12, align: 'left' },
	{ titleKey: 'features.directory.column.employeeNo', width: 12, align: 'left' },
	{ titleKey: 'features.directory.column.dept', width: 24, align: 'left' },
	{ titleKey: 'features.directory.column.mainPost', width: 14, align: 'left' },
	{ titleKey: 'features.directory.column.phone', width: 15, align: 'left' },
	{ titleKey: 'features.directory.column.email', width: 24, align: 'left' },
	{ titleKey: 'features.directory.column.entryDate', width: 12, align: 'center' },
	{ titleKey: 'features.directory.column.status', width: 10, align: 'center', isStatus: true }
];

/** 文件名时间戳：YYYYMMDD-HHmmss */
function buildTimestamp(): string {
	const pad = (value: number) => String(value).padStart(2, '0');
	const now = new Date();

	return (
		`${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}` +
		`-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
	);
}

function buildColumns(employedLabel: string): Column<string[]>[] {
	return FIELD_DEFS.map((field, columnIndex) => ({
		width: field.width,
		header: {
			value: t(field.titleKey),
			fontWeight: 'bold' as const,
			fontSize: 12,
			textColor: '#FFFFFF',
			backgroundColor: HEADER_BACKGROUND,
			align: 'center' as const,
			alignVertical: 'center' as const,
			borderColor: HEADER_BORDER,
			borderStyle: 'thin' as const,
			height: HEADER_ROW_HEIGHT
		},
		cell: (object: string[], objectIndex: number) => ({
			value: object[columnIndex] ?? '',
			align: field.align,
			alignVertical: 'center' as const,
			backgroundColor: objectIndex % 2 === 0 ? STRIPE_BACKGROUND : PLAIN_BACKGROUND,
			borderColor: BODY_BORDER,
			borderStyle: 'thin' as const,
			height: BODY_ROW_HEIGHT,
			textColor: BODY_TEXT,
			...(field.isStatus
				? {
						fontWeight: 'bold' as const,
						textColor:
							object[columnIndex] === employedLabel ? STATUS_EMPLOYED_COLOR : STATUS_RESIGNED_COLOR
					}
				: {})
		})
	}));
}

/**
 * 按当前筛选条件导出通讯录为 .xlsx，返回导出行数。
 * 超限时抛 DirectoryExportLimitError（不生成文件）。
 */
export async function exportDirectoryExcel(options: {
	/** 当前筛选与排序（page/pageSize 除外，由本函数按批量策略填充） */
	params: Omit<DirectoryListParams, 'page' | 'pageSize'>;
}): Promise<number> {
	const { params } = options;

	// 触发导出时才动态加载 write-excel-file 浏览器版（含 fflate）
	const { default: writeXlsxFile, getSheetData } = await import('write-excel-file/browser');

	const rows: DirectoryEntry[] = [];
	let total: number | null = null;
	let page = 1;

	while (true) {
		const result = await fetchDirectory({
			...params,
			page,
			pageSize: EXPORT_PAGE_SIZE
		});

		if (total === null) {
			// 首次请求后优先读 total：超限立即终止，不继续请求后续页
			const serverTotal = result.pagination?.total;

			if (typeof serverTotal === 'number' && serverTotal > DIRECTORY_EXPORT_MAX_ROWS) {
				throw new DirectoryExportLimitError();
			}
			total = typeof serverTotal === 'number' ? serverTotal : null;
		}
		rows.push(...result.data);
		// 无 total 兜底：分页过程中累计，一旦超限立即停止后续请求
		if (rows.length > DIRECTORY_EXPORT_MAX_ROWS) {
			throw new DirectoryExportLimitError();
		}
		const reachedEnd =
			(total !== null && rows.length >= total) || result.data.length < EXPORT_PAGE_SIZE;

		if (reachedEnd) {
			break;
		}
		page += 1;
	}

	if (rows.length === 0) {
		return 0;
	}

	const employedLabel = t('features.directory.filter.employed');

	// 数据行：纯值数组（表头与单元格的值 / 样式统一由 getSheetData + columns 产出）
	const objectRows = rows.map((row) => [
		row.displayName,
		row.username,
		row.employeeNo ?? '',
		row.deptPath ?? '',
		row.mainPostName ?? '',
		row.phone ?? '',
		row.email ?? '',
		row.entryDate ?? '',
		row.employmentStatus === 'employed' ? employedLabel : t('features.directory.filter.resigned')
	]);

	// 4.x 的 writeXlsxFile 不消费 columns.header/cell，必须先经库导出的
	// getSheetData 把 objects 转成 SheetData（自动拼表头行 + 应用单元格样式）
	const sheetData = getSheetData(objectRows, buildColumns(employedLabel));

	await writeXlsxFile(
		sheetData,
		{ stickyRowsCount: 1 },
		{
			fontFamily: 'Microsoft YaHei',
			fontSize: 11
		}
	).toFile(`${t('features.directory.export.fileName')}_${buildTimestamp()}.xlsx`);

	return rows.length;
}
