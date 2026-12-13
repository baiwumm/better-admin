import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // A2 断言阶段按目标拆 workspace 项目（contract 目标矩阵）；
    // 骨架期先提供最小可运行配置。
    include: ['contract/**/*.spec.ts'],
    environment: 'node',
  },
});
