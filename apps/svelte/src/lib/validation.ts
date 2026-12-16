import { z } from 'zod';

/** 排序列共用校验（0-999 整数，对齐 React 端 sort-field.tsx 的 sortFieldSchema）。 */
export const sortFieldSchema = z.number().int().min(0).max(999);
