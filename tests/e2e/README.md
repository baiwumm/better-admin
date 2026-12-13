# tests/e2e — Playwright 跨端 GUI 冒烟（A3）

四个前端各跑同一条主干冒烟：**登录页可达 → 快捷登录管理员 → 控制台侧边栏 →
用户 / 角色模块页表格骨架 → 登出回登录页**。Chromium only，`@playwright/test` **1.66.0**
精确锁版，定位一律用角色 + 可访问名称（中文语言包），**不新增 data-testid**。

## 运行方式

- CI：`.github/workflows/ci.yml` 的 `e2e-smoke` job 拉起全栈（TLS postgres + 三库迁移/种子/
  演示池 → Nest（演示模式）+ React / Vue（构建期内联 `VITE_API_BASE_URL`，`vite preview`）+
  Next / Nuxt（各自服务端）），再跑 `pnpm exec playwright test --config e2e/playwright.config.ts`
- 线上只读冒烟：`.github/workflows/e2e-prod-smoke.yml`（**手动触发**，不默认开定时；
  `e2e/playwright.prod.config.ts` 仅把 baseURL 换成四个演示站）
- 本机：需先手动拉起四个前端与 Nest（本机无数据库时不可用，走 CI）

## 稳定性约定

- 失败重试 1 次，失败附 trace 与截图；`workers: 1`，用例间不共享状态
- 文案统一用**正则匹配**（侧边栏 label 可能被 tooltip / 折叠态包裹，精确匹配易碎）
- 登录成功判定为「离开 `/sign-in`」；模块页断言 URL（`/settings/users`、`/settings/roles`）
  与 `table` 角色骨架，不依赖具体列名

## 已知限制

- **主题切换为「尽力而为」步骤**：四端主题控件形态不同（React / Next 在头部抽屉入口、
  Vue / Nuxt 在偏好抽屉的选项网格），跨端统一入口不稳定，因此该步骤失败只记
  `test.info().annotations`（`theme-toggle`）不判失败。要变成硬断言需先统一四端入口的
  可访问名称（另立决策）。
- 演示池依赖 `tests/contract/scripts/setup-contract-env.sh` 的种子（`sys_admin` 角色 +
  `contract_demo_admin` 用户），未跑该脚本的环境里 demo-login 会 404。
