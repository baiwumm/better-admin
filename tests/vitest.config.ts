import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['contract/**/*.spec.ts'],
    environment: 'node',
    // 契约测试按文件顺序执行（zz-coverage 收尾出覆盖报告）；
    // 关闭文件级并行，避免多 spec 并发在同名目标上创建唯一键冲突的夹具
    fileParallelism: false,
    testTimeout: 20_000,
    hookTimeout: 120_000,
  },
});
