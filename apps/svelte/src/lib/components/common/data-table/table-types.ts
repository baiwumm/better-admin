import type {
	Cell,
	ColumnDef,
	Row,
	RowData,
	Table
} from '@tanstack/svelte-table';
import {
	columnOrderingFeature,
	columnVisibilityFeature,
	createExpandedRowModel,
	createPaginatedRowModel,
	createSortedRowModel,
	rowExpandingFeature,
	rowPaginationFeature,
	rowSelectionFeature,
	rowSortingFeature,
	tableFeatures
} from '@tanstack/svelte-table';

/** 列级 meta 类型（align 控制表头/单元格居中）。 */
export type AppColumnMeta = { align?: 'center' };

const appTableColumnMeta: AppColumnMeta = {};

/**
 * 项目统一的 TanStack Table v9 feature 集（模块级静态注册，对齐 React 端
 * components/common/data-table/table-types.ts）：
 * 列可见性/列排序/行展开（树形表格）+ 行排序 + 分页 + 行选择。
 */
export const appTableFeatures = tableFeatures({
	columnOrderingFeature,
	columnVisibilityFeature,
	rowExpandingFeature,
	rowSortingFeature,
	rowPaginationFeature,
	rowSelectionFeature,
	expandedRowModel: createExpandedRowModel(),
	sortedRowModel: createSortedRowModel(),
	paginatedRowModel: createPaginatedRowModel(),
	// 列级 meta 类型声明（对齐 v9 类型槽机制）：align 控制表头/单元格居中
	columnMeta: appTableColumnMeta
});

export type AppTableFeatures = typeof appTableFeatures;

/** 列表页表格实例类型（v9 原生 API）。 */
export type AppTable<TData extends RowData> = Table<AppTableFeatures, TData>;

/** 列定义类型（业务页 columns 声明用）。 */
export type AppColumnDef<TData extends RowData, TValue = unknown> = ColumnDef<
	AppTableFeatures,
	TData,
	TValue
>;

/** 行类型（cell/header 渲染 props 与行选择桥接用）。 */
export type AppRow<TData extends RowData> = Row<AppTableFeatures, TData>;

/** 单元格类型（cell 渲染 snippet 用）。 */
export type AppCell<TData extends RowData> = Cell<AppTableFeatures, TData>;
