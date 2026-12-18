import { defineConfig, devices } from '@playwright/test';

/**
 * Playwright 跨端 GUI 冒烟（扩栈阶段一 A3，docs/archive/plan-java-svelte.md §4）：
 * 五个前端各一条「登录 → 首屏 → 模块页 → 切主题 → 登出」主干，只跑 Chromium。
 *
 * - 定位用角色 + 可访问名称，默认中文语言包（§10.2 第 16 项：第一版不新增 data-testid）
 * - 目标环境：CI 本地全栈（React / Vue / Svelte 构建期指向本地 Nest，Next / Nuxt 自带服务端）；
 *   线上演示站的只读冒烟做成手动触发的 workflow（不在本配置内）
 * - 服务由 CI job 先行拉起（见 .github/workflows/ci.yml 的 e2e-smoke），
 *   本配置不管理 webServer
 */
export default defineConfig({
  testDir: '.',
  fullyParallel: false,
  workers: 1,
  retries: 1,
  timeout: 60_000,
  outputDir: 'test-results',
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    locale: 'zh-CN',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'react', use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4173' } },
    { name: 'vue', use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4174' } },
    { name: 'svelte', use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:4175' } },
    { name: 'next', use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:3100' } },
    { name: 'nuxt', use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:3101' } },
  ],
});
