# tests/e2e — Playwright 跨端 GUI 冒烟（A3）

五个前端（React / Vue / Next.js / Nuxt / Svelte）各跑同一条主干冒烟：**登录页可达 → 快捷登录管理员 → 控制台侧边栏 →
用户 / 角色模块页表格骨架 → 切深色 → 登出回登录页**。Chromium only，
`@playwright/test` **1.66.0** 精确锁版，定位一律用角色 + 可访问名称（中文语言包），
**不新增 data-testid**。

## 运行方式

- CI：`.github/workflows/ci.yml` 的 `e2e-smoke` job 拉起全栈（TLS postgres + 三库迁移/种子/
  演示池 → Nest（演示模式）+ React / Vue / Svelte（构建期内联 API 地址，`vite preview`）+
  Next / Nuxt（各自服务端）），再跑 `pnpm exec playwright test --config e2e/playwright.config.ts`
- 线上只读冒烟：`.github/workflows/e2e-prod-smoke.yml`（**手动触发**，不默认开定时；
  `e2e/playwright.prod.config.ts` 仅把 baseURL 换成五个演示站、关闭重试；Svelte 随阶段三合入上线后可用）。用例与 CI 完全同一份，
  因为显示名等易变信息一律从响应里取（见下）。本机可直接跑线上配置：
  `pnpm exec playwright test --config e2e/playwright.prod.config.ts`
- 本机跑 CI 配置则需先手动拉起五个前端与 Nest（本机无数据库时不可用，走 CI）

## 稳定性约定

- 失败重试 1 次（线上配置 0 次），失败时 HTML 报告含 trace 与截图，由 workflow 上传
- `workers: 1`，用例间不共享状态
- 文案统一用**正则匹配**（侧边栏 label 可能被 tooltip / 折叠态包裹，精确匹配易碎）
- 登录成功判定为「离开 `/sign-in`」；模块页断言 URL 与 `grid` / `table` 角色骨架，不依赖具体列名
- **不写死登录用户的显示名**：快捷登录的 admin 池是「随机一人」，用例在点击「管理员」时截获
  `/auth/demo-login` 响应，取其 `data.user.displayName` 再用来定位用户菜单。CI 与线上因此共用同一用例
- URL 断言用谓词比较（`toHaveURL((url) => url.pathname === path)`），不拼接正则

## 主题切换（跨端一致入口）

React / Next / Vue / Nuxt 四端的命令面板入口按钮可访问名称并不统一（React / Next 是应用文案「搜索」，Vue / Nuxt 是
Nuxt UI 内置的「搜索…」），所以**不点按钮，统一用 Ctrl+K 打开命令面板**：React / Next 由页头
监听，Vue / Nuxt 是 `UDashboardSearch` 内置快捷键。主题项在两端都是 `role=option`（HeroUI
ListBox 与 Nuxt UI Listbox 一致），文案取自 `layout.prefs.themeMode.dark`（「深色」）。
选中后面板自行关闭，主题经主题 store 写入 `<html>` 的 `dark` 类（View Transition 回调里异步
写入，用轮询等待）。这一段是**硬断言**，不再是「尽力而为」。

Svelte 端在 M1 阶段没有完整命令面板（属 M3），深色切换走页头「主题模式」按钮 → 菜单项
`role=menuitem`（同样文案「深色」），写入 `<html>` 的 `dark` 类后硬断言；M3 再补完整命令面板覆盖。

## 已知限制

- 演示池依赖 `tests/contract/scripts/setup-contract-env.sh` 的种子（`sys_admin` 角色 +
  `contract_demo_admin` 用户）：CI 由该脚本创建，线上是真实演示库里的 `sys_admin` 角色用户。
  两者都不写死用户名，用例只依赖 `/auth/demo-login` 的响应。
- 冒烟只走主干（登录 / 菜单 / 两个列表页 / 主题 / 登出），不覆盖表单校验、权限矩阵与三态
  （Loading / Empty / Error）——那属于各端自己的测试与人工走查。
