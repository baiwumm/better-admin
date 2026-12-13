/**
 * 收尾：契约操作覆盖报告与未覆盖拦截（CASE-PLAN §5）。
 * 文件名 zz- 前缀保证在关闭文件并行时最后执行。
 */
import { describe, expect, it } from 'vitest';
import { finalizeCoverage } from './helpers/coverage';

describe('契约操作覆盖', () => {
  it('77 个操作全部已覆盖或按豁免清单登记', () => {
    expect(() => finalizeCoverage()).not.toThrow();
  });
});
