import { defineConfig, devices } from '@playwright/test';

/**
 * 线上五演示站（Svelte 首次上线后加入）的只读冒烟（手动触发，见 .github/workflows/e2e-prod-smoke.yml）。
 * 与本地配置的差异只有 baseURL（五个演示站）和关闭的重试；用例复用 smoke.spec.ts
 * （线上均为 DEMO_MODE=true 的演示环境，冒烟步骤全只读或走演示会话）。
 * 报告器与本地一致：失败的 HTML 报告内含 trace 与截图，由 workflow 上传。
 */
export default defineConfig({
  testDir: '.',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  outputDir: 'test-results-prod',
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report-prod' }]],
  use: {
    locale: 'zh-CN',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'react', use: { ...devices['Desktop Chrome'], baseURL: 'https://react.better-admin.cc' } },
    { name: 'vue', use: { ...devices['Desktop Chrome'], baseURL: 'https://vue.better-admin.cc' } },
    { name: 'next', use: { ...devices['Desktop Chrome'], baseURL: 'https://next.better-admin.cc' } },
    { name: 'nuxt', use: { ...devices['Desktop Chrome'], baseURL: 'https://nuxt.better-admin.cc' } },
    { name: 'svelte', use: { ...devices['Desktop Chrome'], baseURL: 'https://svelte.better-admin.cc' } },
  ],
});
