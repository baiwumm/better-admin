# Svelte 前端开发执行文档（阶段 C · Phase 9）

> **状态**：进行中（2026-12-15 启动，尚未开始编码）
> **分支**：`feat/svelte-frontend`（2026-12-15 从 `main@cf709793` 切出）
> **规则真源**：`AGENTS.md` §7 / §13 / §15 / §16 / §17 / §18 / §22；`docs/plan-java-svelte.md` §6 / §7 / §10；`docs/shadcn-svelte-guide.md`；`docs/feature-matrix.md`。与规则文档冲突时以规则文档为准。
> **用途**：阶段 C（M0–M4）唯一执行清单与进度追踪。**每个任务完成后必须同步勾选本文件并填证据**，全部任务闭环并验收通过后才允许合入 `main`。
> **分支安排**：按用户 2026-12-15 指示，阶段 C 全部里程碑（M0–M4）在本分支完成、整体验收闭环后一次合入 `main`（覆盖 `plan-java-svelte.md` §3.1 原定的 `feat/svelte-m1` / `feat/svelte-m2-m4` 两次合入安排）。
> **移植基准**：`apps/react/src`（UI Source of Truth，约 299 文件 / 47k 行）是页面结构、交互、三态、响应式、暗色与数据口径的基准；纯 TS 逻辑连同单测优先平移，页面与组件按 **shadcn-svelte** 重写。Svelte 端默认连接 NestJS API（与 React / Vue 同列），线上域名 `svelte.better-admin.cc`（规划）。

---

## 0. 进度追踪规则（每个会话必读）

1. **状态标记**：`[ ]` 未开始 · `[~]` 进行中（在备注写明当前档位/剩余项）· `[x]` 已完成（验收通过才勾）· `[!]` 阻塞/待用户决策（写明原因与需要谁做什么）。
2. **每完成一个任务**：
   - 勾选本文件对应任务，补上「完成记录」（日期 / 提交 hash / 验证命令结果）；
   - 更新 §1「进度总览」的计数与当前里程碑；
   - 同步 `docs/progress.md`（置顶条目，新条目按时间倒序）、`docs/feature-matrix.md`（Svelte 列与统计区、头部说明）、`docs/shadcn-svelte-guide.md`（M0 实测结论 / 组件表补充）、`docs/mechanisms.md`（遇到反直觉框架行为时）、`AGENTS.md` §19（阶段状态变化时）；
   - 按 `AGENTS.md` §10 提交（Conventional Commits 中文描述 + AI trailer，校验见 `ai-commit-trailer` skill）；单次提交单一目的。
3. **里程碑门禁**：每个里程碑结束必须跑通该里程碑全部验证命令（`lint` / `check` / `check-locales` / `test` / `build` / `check:api-types` 等，以 `apps/svelte/package.json` 最终脚本为准）+ CI 全绿；跑不成不得进入下一里程碑，也不得以绕开检查的方式通过。
4. **不阻塞原则**：某个任务被环境/用户操作卡住时，标 `[!]` 并继续做不依赖它的任务；需要用户操作的事项集中在本文件 §7 与 §0.3。
5. **禁止事项**（详见 `AGENTS.md` §22）：
   - 不写 `+server.ts` / `+page.server.ts` / `+layout.server.ts` / `server/`，保持纯 SPA（`ssr = false`）；
   - 不引入 Skeleton / Melt / Flowbite Svelte / daisyUI 等替代组件库；基础控件优先 shadcn-svelte，其次项目级自定义组件（注释说明原因），第三方组件须先评审并记录；
   - 不从 React 端移植 token、不建映射层，直接用 shadcn-svelte 默认 CSS 变量与 `.dark`；
   - 不凭记忆写 Svelte / SvelteKit / shadcn-svelte API：动手前用 `svelte-code-writer` 的 `npx @sveltejs/mcp get-documentation` 查官方文档，并读 `.agents/skills/` 下 `svelte-core-bestpractices`、`shadcn-svelte` 的 SKILL.md 与对应 reference；产出后跑 `svelte-autofixer`。
   - 改动其它技术栈仅限本阶段必需（如 M0 的 Nest 本地 CORS 白名单、文档站/README 现状同步），不要顺手改业务。

---

## 0.1 开工前检查结论（阻塞点评估，2026-12-15）

### 结论：**无硬阻塞，可以开工**（1 个本地环境缺口 + 1 组上线前置用户操作，均不阻塞编码启动）

| 检查项 | 结论 | 证据 / 说明 |
| --- | --- | --- |
| 本机 Node | ✅ 满足 | `v24.15.0`；`@sveltejs/kit@3.5.2` 要求 Node `>=22.17`；CI Node 22 也满足 |
| 本机 pnpm | ✅ 可用 | `12.11.2`；仓库现有 lockfile 均为 v9.0；建议 `apps/svelte` 的 `packageManager` 钉 `pnpm@12.3.4`（与 Nuxt 同线、CI matrix 同值）；`corepack` 本机不可用，不影响直接使用 pnpm |
| npm registry | ✅ 可达 | `pnpm view` 实测可查询；以下版本均可拉取：`@sveltejs/kit@3.5.2`、`@sveltejs/adapter-static@4.0.1`、`shadcn-svelte@1.8.2`、`svelte@5.61.0`、`svelte-check@4.8.0`、`sv@1.10.0`、`@tanstack/svelte-query@5.90.2`、`@tanstack/svelte-table@9.3.2`、`@unovis/svelte@1.8.1`、`@lucide/svelte@1.91.0`、`i18next@27.2.12`、`svelte-sonner@1.2.3`、`sveltekit-superforms@3.1.0`、`mode-watcher@1.1.0` |
| Svelte skills | ✅ 已装 | `.agents/skills/svelte-core-bestpractices`、`svelte-code-writer`、`shadcn-svelte` 均存在（`docs/shadcn-svelte-guide.md` §7） |
| 图像渲染 Chrome | ✅ 有 | `C:\Program Files\Google\Chrome\Application\chrome.exe` 与 Edge 均存在 |
| **Python / Pillow** | ❌ **环境缺口（M0 图标步骤前需解决）** | `python` / `python3` 是 Windows 应用商店占位（不可用），`shadcn-svelte-guide.md` 与 `build-assets.py` 注释里的 `.workbuddy` Python venv 已不存在。`assets/logo/build-assets.py`（M0-10 需扩展端清单并运行）依赖 Python + Pillow。**请用户确认**：安装/指定可用的便携 Python + Pillow，或批准用 Node/Playwright 等价实现图标生成。 |
| SvelteKit 3 + shadcn-svelte CLI 兼容性 | ⚠ 待 M0-2 实测（非阻塞） | 计划 §8 第 1 项已知风险：CLI 文档仍写 `$lib` / `svelte.config.js` / `vite.config.js`，项目约定 `#lib` / `vite.config.ts`。包元数据正常（`shadcn-svelte@1.8.2` peer `svelte ^5`；`kit@3.5.2` peer `vite ^8`，与计划 Vite 线一致），M0-2 第一优先实测；解决不了带备选方案报告。 |
| 页面保活（多标签） | ⚠ M0-3 给结论（最大工程风险） | Svelte 无 KeepAlive 原语；M0 第 7 项验证，做不了按计划登记为已知差异并在功能矩阵如实标注。 |
| M0 其余实测项（§8 #2–#13） | ⚠ 里程碑内逐项验证 | 见 M0-3 子表；表单项库/暗色切换器版本均可用（#26 待 M0 定稿并登记 requirements §7.3）。 |
| Playground 三依赖 | ⚠ 需确认（非阻塞） | `react-okr-tree` / `vue3-okr-tree` / `theme-switch-animation` 无 Svelte 版（计划 §10 #25）；默认按计划把 Svelte 端演示场标 ⬜，如用户另行提供 Svelte 包再实现。 |
| M2 尚未定型的库选型 | ⚠ 里程碑内决策 | 公告富文本、架构图可视化、Excel 导出在 Svelte 侧需选框架无关/可评审实现（Vue 用 Tiptap / @vue-flow/core / write-excel-file）；M2 开始前完成选型并记录评审（§7）。 |
| 上线平台操作 | ❗ 需要用户（合并/上线前） | Render `CORS_ORIGINS` 追加 `https://svelte.better-admin.cc`；EdgeOne Makers 新建项目（根 `apps/svelte`、生产关联 `svelte-release`、配置构建期 `API_BASE_URL`）；DNSPod 加 `svelte` CNAME；本地/合并前初始化 `svelte-release` 分支。详见 §7 与 `plan-java-svelte.md` §7.4。 |

### 0.2 本机工作约定

```bash
cd /e/personal-project/better-admin
# 本机 Node/pnpm 直接用；Svelte 应用依赖独立安装（仓库不做 workspace）
# 开发端口 5175（5173=React、5174=Vue 已占且 strictPort）
# 默认连接本地 NestJS：http://localhost:3000/api
```

- 本地 API 依赖 NestJS（`apps/nest`，`pnpm --dir apps/nest dev` 或启动已有实例）与共享数据库；Svelte 端不需要 secrets。
- 运行任何 Svelte 命令前先读对应技能与官方文档（AGENTS §22）；本机无 Docker 时数据库相关验证沿用现有本地隔离 PG 方案（如需要）。
- `apps/svelte/package.json` 的 `packageManager` 与 `.github/workflows/ci.yml` matrix 的 `pnpm` 值保持一致（建议 `12.3.4`）。

### 0.3 阶段 C 验收总标准（全部满足才允许合入 main）

1. `apps/svelte` 各门禁全绿：`lint`、`svelte-check`（`check`）、`check-locales`、`test`、`build`、`check:api-types`（脚本名以最终 `package.json` 为准）；CI `app` 矩阵 Svelte 组合与 `e2e-smoke` Svelte 目标全绿，`gate` 绿。
2. 功能矩阵 Svelte 列：M0–M3 全部 ✅；M4 演示场按决定（默认 ⬜）处理，其余全部 ✅ 并更新统计区；文档同步完成（progress / mechanisms / shadcn-guide / AGENTS / requirements / plan / launch-runbook / README / 文档站）。
3. 页面结构、交互、三态、响应式、暗色、中英切换、路由守卫与 React 基准一致（功能对齐优先于像素级）；未登录拦截、深链刷新 200、登录 / 演示登录 / 401 刷新闭环、登出。
4. 上线前用户操作（§7）完成；合并后线上冒烟通过（`svelte.better-admin.cc`，手动 `e2e-prod-smoke` 加入 Svelte 目标）或按用户确认的验收方式执行。
5. 全部代码、测试、文档提交在本分支，经用户验收并明确「合入」后 squash 合入 `main`。

---

## 1. 进度总览

| 里程碑 | 内容 | 任务数 | 已完成 | 状态 |
| --- | --- | --- | --- | --- |
| **M0** | 工程基建与骨架 + 13 项技术验证 | 11 | 0 | ⬜ 未开始 |
| **M1** | 认证、我的账户、六个核心管理模块 + GUI 冒烟 | 11 | 0 | ⬜ 未开始 |
| **M2** | 组织中心 8 项 + Dashboard | 10 | 0 | ⬜ 未开始 |
| **M3** | 偏好设置、多标签、列设置、命令面板、路由过渡 | 6 | 0 | ⬜ 未开始 |
| **M4** | Playground（可选）、文档收尾、上线与最终验收 | 5 | 0 | ⬜ 未开始 |
| **合计** | | **43** | **0** | |
| **贯穿** | 前端纯逻辑回归测试 / 文档与进度同步 / 依赖评审（持续） | — | — | 持续 |

> Svelte 功能矩阵目标：M0 完成 5 项 → M1 后 14 项 → M2 后 23 项 → M3 后 28 项 → M4 后终态除演示场（允许 ⬜）外全部 ✅（`docs/feature-matrix.md` 口径）。
> 当前里程碑：**M0**；下一步：M0-1 脚手架。

---

## 2. M0 — 工程基建与骨架（11 项任务，含 13 项技术验证）

**里程碑验收**：build / `svelte-check` / ESLint / 测试全绿并接入 CI；未登录访问受保护路由被拦截；深链刷新 200；明暗与中英切换生效；13 项验证均有结论并回写 `shadcn-svelte-guide.md` §8 / `mechanisms.md`。

| 编号 | 任务 | 状态 | 验收 / 证据 |
| --- | --- | --- | --- |
| M0-1 | **脚手架与 SPA 模式**：`npx sv create`（TypeScript，按 `svelte-code-writer` 官方文档核对 SvelteKit 3 写法）；`vite.config.ts` 配置 `@sveltejs/adapter-static` 与 `fallback`（不用 `index.html` 作 fallback）；根 `+layout.ts` `export const ssr = false`；`#lib` 导入别名；`src/env.ts` `defineEnvVars`（见 M0-8）；端口 5175 + `strictPort`；仓库内无 `+server.ts` / `+page.server.ts` / `+layout.server.ts` / `server/` | [ ] | `build` 通过；产物有 fallback；静态预览深链 200；无服务端文件 |
| M0-2 | **shadcn-svelte 初始化**：`npx shadcn-svelte@latest init`（`components.json` 别名配成 `#lib`，必要时按官方文档/manual 处理 CLI 与 SvelteKit 3 的差异）；按组件优先级 `add` 基础组件（Button/Input/Field/Dialog/AlertDialog/DropdownMenu/Select/Sidebar/Tabs/Card/Table/Badge/Avatar/Checkbox/Sheet/Command/Alert/Empty/Skeleton/Spinner/Separator/Textarea/Sonner 等）；vendor 件不手改（确需修改文件头注明） | [ ] | 指引 §8 #1 结论回写；`add` 组件经 `#lib` 导入通过 `svelte-check` |
| M0-3 | **13 项 M0 技术验证全部出结论**：逐项见下方子表，结论回写 `shadcn-svelte-guide.md` §8、反直觉项写 `mechanisms.md`、`requirements.md` §7.3（表单库/暗色切换器定稿） | [ ] | 13/13 有「可行/回退」结论与验证记录 |
| M0-4 | **契约类型与 API 类型别名层**：与 React/Vue 同口径安装 `openapi-typescript`（精确锁 `7.13.0`）并配 `gen:api-types` / `check:api-types`（读 `apps/nest/openapi/openapi.yaml`，生成物入库，CI 防漂移）；`src/lib/api-types.ts` 作为别名层（手写基建类型 + 契约派生别名），接入 `api-types.generated.ts` | [ ] | `gen:api-types` 可复现无 diff；`svelte-check` 通过；契约版本 v1.14.10 |
| M0-5 | **API 客户端、认证状态与路由守卫**：`lib/api-client`（信封解包、错误 code 本地化、Bearer token、401 单次刷新 + 并发请求去重/重放保护，对齐 React `src/lib/api-client.ts` 行为）；认证 store（Svelte 5 runes，`*.svelte.ts`；localStorage 持久化/恢复，登出清理）；路由白名单与守卫（未登录 → `/sign-in?redirect=`，错误页登录要求与 React/Vue 一致）；错误页 403/404/500 全屏页 + catch-all 404；异常页菜单 `/exception/*`（全宽 embedded 展示，`FULL_WIDTH` 规则） | [ ] | 未登录访问受保护路由拦截；深链刷新 200；登录后恢复会话；403/404/500 全屏可达（登录要求对齐 React） |
| M0-6 | **全站 i18n（zh-CN/en）**：`i18next` 27.2.12 + 响应式封装（语言切换即时重渲染）；复用 React 七个命名空间语言包（`apps/react/src/i18n/locales`）；平移 `sync-locales` / `check-locales` 口径（`sync-locales` 写复制脚本；`check-locales` 校验键对齐与缺失）；语言持久化（localStorage）、文档标题随语言切换 | [ ] | 指引 §8 #5 结论；中英切换即时生效；`check-locales` 通过；语言包与 React 无漂移 |
| M0-7 | **主题系统（明暗）**：shadcn-svelte 默认 CSS 变量与 `.dark` 机制；三态 system / light / dark；首屏防闪烁；切换即时生效（M0 实测 `mode-watcher@1.1.0` 或等价实现并定稿）；不移植 React token、不建映射层 | [ ] | 指引 §8 #4 结论；GUI 实测三态切换生效、刷新保持 |
| M0-8 | **公开环境变量**：`src/env.ts` 用 `defineEnvVars` 声明 `API_BASE_URL`、`APP_NAME`、`APP_DESC`、`DOCS_URL`、`BLOG_URL`（**无前缀**；在 AGENTS §9 登记 Svelte 例外），`public: true` / `static: true`；业务从 `$app/env/public` 导入；默认 API `http://localhost:3000/api`，未传/缺省有明确提示；`.env.example`；`vite build` 构建期内联 | [ ] | 指引 §8 #12 结论；产物内联构建期 API 地址；缺失时有提示 |
| M0-9 | **布局骨架与基础 UI 综合件**：按 React `layouts/admin-layout.tsx` 与块级结构实现侧边栏（shadcn `Sidebar.*`：折叠/offcanvas/icon、移动端 `openMobile`）、顶栏（面包屑/搜索/通知占位/语言/主题/用户菜单）、菜单树来自 `/menus`（可见性过滤、父级展开、图标 `@lucide/svelte`）、路由标题与 Document title、Toast（`svelte-sonner`）、三态综合件（Empty/Skeleton/Spinner/Alert）、全宽页面白名单；异常页菜单结构 | [ ] | 与 React 布局/导航/折叠/响应式对齐；`svelte-check`/lint/build 通过；路由守卫与标题生效 |
| M0-10 | **仓库接入与发布准备**：`apps/svelte` `package.json`（`packageManager` 与 CI 一致）、`.env.example`、README；CI `app` 矩阵加 Svelte 组合（`lint` / `check-locales` / `check:api-types` / `typecheck` / `test` / `build`，更新 `ci.yml` 注释中的组合数）；Dependabot npm `/apps/svelte`；`edgeone.json`（SPA `rewrites: /* → fallback`）；`deploy-svelte.yml`（仿 `deploy-react.yml`：`apps/svelte/**` 变化推 `svelte-release`；并初始化 `svelte-release` 分支）；`assets/logo/build-assets.py` 扩展 Svelte（端清单/PNG/webmanifest/字体一致性 `FONT_APPS`）并运行生成 `public/` 图标与 head 声明（**依赖 Python/Pillow，见 §0.1 缺口**）；`apps/nest/src/main.ts` CORS 内置白名单补 `http://localhost:5175`（改动 Nest 仅此一处）；`scripts/sync-versions.mjs` 自动覆盖新 package.json（跑一次确认 1.2.4）；根 README / 文档站端口表在 M4 统一回写 | [ ] | 图标脚本扩展且生成物一致（或登记 Python 缺口解决方案）；CI 矩阵绿；`edgeone.json`/workflow 就绪；CORS 本地 5175 放行 |
| M0-11 | **M0 门禁与文档回写**：`lint` / `check`（svelte-check）/ `check-locales` / `test` / `build` / `check:api-types` 全绿；CI 全绿；`docs/progress.md` 新条目；`feature-matrix.md` Svelte 列 5 行（全站 i18n / 主题系统 / 错误页 / 异常页菜单 / 路由权限守卫）→ ✅ 并更新统计（5/30）；`shadcn-svelte-guide.md` §8 结果与组件表补充；`mechanisms.md` 反直觉结论；`AGENTS.md` §19 阶段状态 | [ ] | 全部命令与 CI 绿；文档回写完成；未登录/深链/明暗/中英验证通过 |

### M0-3 子表：指引 §8 的 13 项技术验证（每项独立结论）

| # | 验证事项 | 状态 | 结论 / 证据（回写指引 §8） |
| --- | --- | --- | --- |
| 1 | `shadcn-svelte` CLI 在 SvelteKit 3 下初始化（`#lib` 别名、`vite.config.ts`） | [ ] | |
| 2 | SPA 模式构建（fallback 页、深链预览、无服务端文件） | [ ] | |
| 3 | 表单校验方案（`sveltekit-superforms` 候选；能复用 Zod schema + `Field` 校验态） | [ ] | |
| 4 | 暗色模式切换器（`mode-watcher` 候选；system/light/dark 三态） | [ ] | |
| 5 | `i18next` 响应式封装 + 接入 `sync-locales` / `check-locales` | [ ] | |
| 6 | 命令面板中文搜索（`Command` 过滤中文/拼音前缀可命中） | [ ] | |
| 7 | 页面保活（多标签页）方案结论（记入 `mechanisms.md` 或登记已知差异） | [ ] | |
| 8 | 路由过渡动画（`onNavigate` 返回 Promise 配合 `document.startViewTransition`，9 预设 / 3 档速度 / reduced-motion 降级） | [ ] | |
| 9 | DataTable 组合件对接 `@tanstack/svelte-table`（列显隐/排序/分页/行选择） | [ ] | |
| 10 | 偏好设置九项落到 shadcn-svelte CSS 变量并持久化 | [ ] | |
| 11 | 演示场依赖决策（三包无 Svelte 版；默认 M4 标 ⬜，需用户确认） | [ ] | |
| 12 | 公开环境变量（`defineEnvVars`；构建期内联与缺省提示） | [ ] | |
| 13 | 本地开发端口 5175 + Nest CORS 白名单 + 文档端口表 | [ ] | |

---

## 3. M1 — 认证、我的账户、六个核心管理模块 + GUI 冒烟（11 项任务）

**里程碑验收**：功能矩阵 Svelte 列累计 14 行 ✅（M0 5 + M1 9）；`tests/e2e` Svelte 目标通过；`apps/svelte` 全门禁与 CI 绿；对照 React 基准逐页检查功能/交互/三态/响应式/暗色/中英。

| 编号 | 任务 | 状态 | 验收 / 证据 |
| --- | --- | --- | --- |
| M1-1 | **认证（登录/登出/刷新/me）**：登录页结构/表单校验/记住我/错误提示对齐 React；登录 / 刷新轮换 / 登出（撤销 refresh token）/ 会话恢复；401 自动刷新与并发去重；登出后清理与跳转；路由守卫与 `/menus` 可见性联动 | [ ] | 登录/刷新/登出/会话恢复全链路；未登录拦截；401 刷新闭环 |
| M1-2 | **演示模式（快捷登录 / 只读守卫）**：登录页「管理员 / 随机用户」快捷登录按钮（`POST /auth/demo-login` kind admin/random）；`DEMO_READONLY` 403 错误本地化 toast 提示（不新增错误弹窗）；演示模式关闭时按钮行为/隐藏规则对齐 React | [ ] | 两 kind 均可登录；只读写操作 403 提示本地化；与 React 行为一致 |
| M1-3 | **我的账户（资料/邮箱/密码/头像）**：双 Tab 六卡结构对齐 React；资料编辑（昵称/手机/标签/个人链接前缀剥离与校验/网站）；邮箱修改（当前密码确认）；改密（密码策略预检 + `PASSWORD_*` 错误映射 + 成功后清会话跳登录）；头像裁剪 256×256 WebP 上传 / 删除（multipart 字段名 `file`，`AVATAR_*` 错误映射）；资料变更后 auth-store 快照与侧边栏同步 | [ ] | 六卡功能可用；头像上传/删除闭环；错误码映射与 locale 文案一致；`password-validation` 单测平移 |
| M1-4 | **DataTable 基础组合件与列表层**：基于 `@tanstack/svelte-table` + shadcn `Table` 搭 DataTable（排序/分页/行选择/搜索/骨架/空态/加载/错误重试三态）；列表 query/store 组合式（对齐 React `use-list-query` / `create-list-store` 的语义：queryKey、缓存隔离、搜索提交、分页参数）；列设置留到 M3 | [ ] | 六模块列表可复用；工具函数单测（分页/搜索/排序/选择）通过 |
| M1-5 | **用户管理**：CRUD、状态切换、重置密码、批量删除、关联角色/部门/岗位表单（含校验/长度/密码策略/主岗约束）、超级管理员保护错误映射、列表筛选/排序/分页对齐 React | [ ] | 功能对照 React 页面完整；相关校验/错误码/三态一致 |
| M1-6 | **角色管理**：CRUD（code 锁定）、菜单授权树与提交/回显、`super_admin` 保护（`SUPER_ADMIN_ROLE_PROTECTED` 等错误映射）、关联用户列（头像堆叠 ≤3 + +N）与分页名单抽屉（`GET /roles/{id}/users`） | [ ] | CRUD + 授权 + 关联用户列/抽屉功能对齐 React |
| M1-7 | **权限管理（只读）**：10 位掩码权限字典只读列表（label/bits/icon），与契约 `/permissions` 对齐（含 EXPORT 中文 label 等既有口径） | [ ] | 只读列表与字段展示对齐 |
| M1-8 | **菜单管理**：树形 CRUD、add-child、搜索、父级防环、`MENU_*` 错误映射、图标选择、表单校验（i18nKey 正则/to 唯一等）对齐 React | [ ] | 树形展示/展开/搜索/表单提交/错误提示与 React 一致 |
| M1-9 | **字典管理**：类型 + 项双栏 CRUD、选中类型派生与回退、保存回填业务字典缓存（dict-store 等价实现）、排序/启用禁用、`DICT_*` 错误映射 | [ ] | 双栏 CRUD 与缓存联动对齐；刷新后缓存行为一致 |
| M1-10 | **日志管理**：列表（类型筛选以字典 `log_type` 为真源/内置枚举降级、搜索/分页/排序）、详情（JSON detail 展示）、批量删除（ids 校验/上限/错误码） | [ ] | 列表/详情/批量删除与 React 对齐 |
| M1-11 | **GUI 冒烟接入与 M1 门禁/文档**：`tests/e2e/playwright.config.ts` 加 `svelte` 项目（独立预览端口，如 4175 或按约定）；`smoke.spec.ts` 兼容 shadcn-svelte 渲染角色（table/grid/button/option 等可访问名称与共享 i18n 文案对齐 React）；CI `e2e-smoke` 启动 Svelte 静态预览并跑 Svelte 目标（构建期 `API_BASE_URL` 指向本地 Nest）；`docs/feature-matrix.md` M1 9 行 ✅（累计 14/30）；progress/guide/mechanisms 更新；全门禁 + CI 绿 | [ ] | `tests/e2e` Svelte 目标通过（无静默跳过）；CI `e2e-smoke` 绿；文档回写完成 |

> M1 原计划含 `svelte.better-admin.cc` 上线；现按用户单分支要求，代码与部署配置在 M0/M1 完成，**线上部署/域名/平台操作集中在最终合并与 §6 清单**（合并后执行线上冒烟并回写）。

---

## 4. M2 — 组织中心 8 项 + Dashboard（10 项任务）

**里程碑验收**：功能矩阵 Svelte 列累计 23 行 ✅；全门禁与 CI 绿；组织中心与 Dashboard 逐页对照 React 基准（含 M2 选型评审记录）。

| 编号 | 任务 | 状态 | 验收 / 证据 |
| --- | --- | --- | --- |
| M2-1 | **组织管理**：左树右表（`/org/depts` 树 + 列表）、CRUD、拖拽排序（`PATCH /org/depts/sort`）、负责人选择、搜索/筛选/分页、全宽/空态/三态对齐 React | [ ] | 树/表/排序/表单/错误码对齐；组织树交互按 shadcn 组件或项目级组件实现 |
| M2-2 | **岗位管理**：CRUD（所属组织/分类/职级/状态）、组织树筛选、在职成员穿透抽屉（`GET /org/posts/{id}/members` 分页） | [ ] | 列表/筛选/成员抽屉对齐；错误映射一致 |
| M2-3 | **人员通讯录**：组织树筛选 + 关键词 + 在职状态筛选 + 服务端分页；`?deptId=` URL Query 双向同步；主岗/部门路径展示；三态 | [ ] | URL 双向同步、筛选/分页/字段对齐 |
| M2-4 | **公告管理**：富文本编辑（Svelte 选型先评审并记录：优先框架无关实现或官方 Svelte 集成；不使用替代 UI 组件库）、范围选择三粒度（部门/岗位/人员）、定时发布、撤回、详情抽屉、已读人员头像堆叠列、已读/未读名单（分页/加载更多）、一键催办、错误码映射 | [ ] | 完整业务闭环对齐 React；选型记录在 `mechanisms.md`/`requirements.md` 或 progress |
| M2-5 | **我的公告**：左列表右详情（`?noticeId=` 驱动选中）、阅读状态筛选 + 标题搜索 + 分页、置顶标签、发布人 UserInfo、进入详情记已读、动态标题/tab 标题规则对齐 React | [ ] | URL 驱动选中、筛选/搜索/分页/已读与 React 一致 |
| M2-6 | **站内信通知**：Header 铃铛 + 未读数（60s 轮询）、未读/全部筛选、类型图标/未读点、标记已读/全部已读、链接跳转 `/org/notices/:id`（登录可达的消费路由，不走菜单权限） | [ ] | 铃铛/未读数/筛选/已读/跳转全链路；轮询按 React 口径 |
| M2-7 | **架构图谱**：只读组织架构可视化（平移/缩放/Fit View/折叠展开），复用组织树接口；实现方式先选型（可自定义 SVG/Canvas 或评审后引入轻量库）；样式跟随主题语义 token | [ ] | 平移/缩放/Fit/折叠/节点展示对齐 React；暗色适配 |
| M2-8 | **通讯录 Excel 导出**：`write-excel-file` 动态加载（或评审等价方案）、串行分页批量、`total` 超限拦截（上限 10000）、企业级样式（品牌色表头/斑马纹/状态高亮/冻结首行）、`EXPORT` 权限位门控与 loading | [ ] | 导出文件内容/列/样式/上限/门控对齐 React（可在浏览器手工验证） |
| M2-9 | **Dashboard 概览**：`GET /stats/overview` 取数；KPI 卡（数字滚动可用 `@number-flow/svelte` 或等价、sparkline、环比 badge）；登录趋势面积图 + 角色占比环形图（`@unovis/svelte`，口径对齐 Vue 端；主色分类色、Tooltip、7/30 日 Tabs 本地 slice、最近动态/公告、骨架/错误重试/入场动画/reduced-motion）；数据口径与契约 v1.12.0 一致 | [ ] | 页面 7/30 Tabs、图表、KPI、最近动态/公告与 React/Vue 信息口径一致；无多余请求 |
| M2-10 | **M2 门禁与文档回写**：全门禁 + CI；`feature-matrix.md` M2 9 行 ✅（累计 23/30）；progress/mechanisms/shared logic tests 更新 | [ ] | 9 行标记与统计正确；CI 绿；文档回写 |

---

## 5. M3 — 偏好、多标签、列设置、命令面板、路由过渡（6 项任务）

**里程碑验收**：功能矩阵 Svelte 列累计 28 行 ✅；全门禁与 CI 绿；与 React 基准的偏好/多标签/列设置/命令面板/动画行为一致（保活如为近似方案则在文档与矩阵如实登记）。

| 编号 | 任务 | 状态 | 验收 / 证据 |
| --- | --- | --- | --- |
| M3-1 | **偏好设置抽屉**：九项全部落地（主题色含随机换色 + Black / 模式 / 色彩模式正常灰色彩弱 / 动画方向 / 路由动画 9 预设 / 速度 3 档 / 圆角 4 档 / 多标签显隐 / 重置）；落到 shadcn-svelte CSS 变量；持久化与首屏恢复；与路由动画/多标签/列设置联动 | [ ] | 九项逐项生效并持久化；重置恢复默认；M0 验证结论落实 |
| M3-2 | **多标签页与页面保活**：移植 `tabs-model` 及单测（32 用例口径参考 Vue/React）；tabs store（sessionStorage 持久化 + 标题快照/动态标题）；TagsBar（固定控制台、关闭热区/中键、右键菜单、横向滚动/拖拽/键盘可达视 React 口径）；保活按 M0 结论实现真实保活，或按计划登记已知差异并在 feature-matrix 标注；显隐开关接偏好 | [ ] | 标签打开/关闭/刷新/持久化/动态标题；保活行为与登记一致；tabs-model 单测通过 |
| M3-3 | **DataTable 列设置**：列可见性勾选 + 拖拽排序（`column-setting:{userId}:{routePath}` 持久化 key，与其它端互读格式一致）；10 个列表页接入；重置/回退动画按 React 基准；Popover/拖拽组件按 shadcn 组件规则实现 | [ ] | 列显隐/排序/重置/持久化/跨端 key 兼容；10 页接入 |
| M3-4 | **命令面板**：`Command` 组件实现；Ctrl+K 打开；菜单树按顶层分组（以 React 端 command-menu 口径为准；注意 Vue/Nuxt 钻取是有意差异，以 React 基准对齐）；中文/拼音前缀搜索（M0 验证）；快捷链接组；主题组（走 design-theme-store 切换，带揭示动画）；懒加载 chunk 与可访问名称对齐 GUI 冒烟 | [ ] | Ctrl+K/搜索/分组/主题切换/快捷链接；GUI 冒烟主题步骤经命令面板可完成 |
| M3-5 | **路由过渡动画**：用 SvelteKit `onNavigate` + `document.startViewTransition` 实现；复用 `themes/route-transitions.ts` 的 9 预设 / 3 档速度 / 方向反转 / `prefers-reduced-motion` 降级；偏好设置驱动；KeepAlive 刷新重播若适用；不引入第三方动画库 | [ ] | 9 预设与速度生效、方向感知、降级无动画但导航正常；与 React 动画口径一致 |
| M3-6 | **M3 门禁与文档回写**：全门禁 + CI；`feature-matrix.md` M3 5 行 ✅（累计 28/30）；progress/mechanisms 更新 | [ ] | 5 行标记与统计正确；文档回写 |

---

## 6. M4 — Playground（可选）、上线与文档收尾（5 项任务）

**里程碑验收**：除演示场按决定（默认 ⬜）外，Svelte 列 29 行 ✅ / 统计准确；文档站与全仓现状表述统一；用户平台操作完成；线上 `svelte.better-admin.cc` 冒烟通过；最终验收后合入 main。

| 编号 | 任务 | 状态 | 验收 / 证据 |
| --- | --- | --- | --- |
| M4-1 | **Playground 演示场决策与落地**：三依赖无 Svelte 版（`react-okr-tree` / `vue3-okr-tree` / `theme-switch-animation`）。默认按计划在功能矩阵标 ⬜；如用户提供/批准 Svelte 实现则对齐 10 页并标 ✅；需在执行前与用户确认（§0.1 待定项） | [ ] | 决策记录 + 矩阵对应行如实标注（保持 10 页/菜单/占位规则） |
| M4-2 | **文档站与全仓现状表述统一**：文档站补 Svelte 介绍页/架构/快速开始/端口/版本/功能矩阵说明；中英文 README、Dependabot、PR/issue 模板端复选框、`SECURITY.md`、`CONTRIBUTING.md`、AGENTS §3/§4/§9/§16/§17/§19、requirements、GLOSSARY、feature-matrix 头部/统计、`docs/plan-java-svelte.md`（阶段状态/验收/变更记录）、`docs/launch-runbook.md`（新增 `## 8 · Svelte` 并更新 §0.1/§0.5/§1.1/§7）；`apps/website/lib/__tests__/site.test.ts` 中「恰好四个前端演示站」等断言随 Svelte 加入同步更新；`docs/shadcn-svelte-guide.md` 状态从「尚未开始」改为已完成/实测结论 | [ ] | `apps/website` lint/typecheck/test/build 绿；全仓现状表述无「四端」陈旧口径；文档站页面/测试同步 |
| M4-3 | **上线前平台操作与部署配置核对**（需用户操作，详见 §7）：Render `CORS_ORIGINS` 追加 `https://svelte.better-admin.cc`；EdgeOne Makers 新建项目（根 `apps/svelte`、生产关联 `svelte-release`、配置构建期 `API_BASE_URL`）；DNSPod 加 `svelte` CNAME；`svelte-release` 分支初始化；`deploy-svelte.yml`/`edgeone.json` 核对；`tests/e2e` 线上冒烟（`e2e-prod-smoke`）加 Svelte 目标并确认只读冒烟用例 | [ ] | 平台操作逐项确认；合并前后部署 workflow 成功；线上地址可访问、深链刷新 200 |
| M4-4 | **最终门禁、验收与合并**：`apps/svelte` 全门禁 + 全仓 CI `gate` 全绿；`e2e-smoke` 四端+ Svelte 目标全绿；线上冒烟通过；功能矩阵/统计/文档全部同步；向用户提交验收清单，等待明确「合入」后 squash 合并 `main`（不自行合入）；合并后确认部署与线上验证，回写 progress.md 收尾条目（按 AGENTS §13/§19） | [ ] | CI 全绿；用户验收通过并明确合入；合并后线上验证通过 |
| M4-5 | **阶段文档收尾**：`docs/plan-java-svelte.md` 状态更新（阶段 C 完成、可按 §13 归档）；整理并沉淀本次 Svelte 开发中的反直觉结论（`mechanisms.md`）；`docs/shadcn-svelte-guide.md` 变更为现状文档；处理临时/过程文档；确认无 `docs/java-backend-fix.md` 类临时文件遗留 | [ ] | 文档一致性检查通过；无过期指针/失效引用 |

---

## 7. 需要用户操作 / 确认的事项

| 项 | 时机 | 内容 | 状态 |
| --- | --- | --- | --- |
| Python/Pillow（本机图标脚本依赖） | 不晚于 M0-10 图标生成前 | 本机 `python` 仅为 Store 占位；`build-assets.py` 需要 Python + Pillow。请安装/指定便携 Python 环境或批准替代（用 Node + Chrome/Playwright 等价实现图标生成，同时保持脚本为唯一入口） | ❗ 待确认 |
| Render `CORS_ORIGINS` | 合并上线前 | 线上 Nest 的 `CORS_ORIGINS` 追加 `https://svelte.better-admin.cc`（它一旦设置即整体替换内置白名单；本地/合并前可先确认现有值） | ❗ 待操作 |
| EdgeOne Makers 项目 | 合并上线前 | 新建项目：根目录 `apps/svelte`，生产环境关联 `svelte-release` 分支（预览自动部署关闭），环境变量配置构建期 `API_BASE_URL`（如 `https://api.better-admin.cc/api`，同时按需 `APP_NAME`/`APP_DESC` 等公开变量） | ❗ 待操作 |
| DNSPod CNAME | 合并上线前 | 为 `svelte` 添加 CNAME 指向 EdgeOne 提供的接入值 | ❗ 待操作 |
| `svelte-release` 分支 | 合并前/首次部署前 | `git push origin main:refs/heads/svelte-release`（若 `deploy-svelte.yml` 未首次自动创建）；随后 EdgeOne 生产关联该分支 | ❗ 待操作（可在 M0-10 准备） |
| Playground 三依赖 | M4-1 前 | 无 Svelte 版；按计划默认 Svelte 端标 ⬜。若你另行提供 Svelte 版包或希望补包，请在 M4 前告知 | ⏳ 默认按 ⬜，待确认 |
| M2 选型（公告富文本 / 架构图 / Excel 导出） | M2 开始前 | 优先框架无关/可评审实现（如 Tiptap 需确认 Svelte 集成、架构图自定义 SVG/Canvas 或评审库、`write-excel-file` 直接使用需确认浏览器 API）；选型结论记录评审 | ⏳ M2 决策 |
| 表单库/暗色切换器 | M0-3 | 候选 `sveltekit-superforms` / `mode-watcher`（版本已确认可用）；M0 实测定稿并登记 `requirements.md` §7.3 | ⏳ M0 内定 |

---

## 8. 风险与应对（执行期持续更新）

| 风险 | 应对 |
| --- | --- |
| SvelteKit 3 很新，shadcn-svelte CLI / 文档可能未跟上（`#lib`、`vite.config.ts`） | M0-2 首先实测；CLI 不行走官方文档手工初始化/配置；结论回写 `shadcn-svelte-guide.md` §8 与 `mechanisms.md`；不通过常规 API 猜测（用 `@sveltejs/mcp` 查文档） |
| 页面保活（多标签）无 Svelte 原语 | M0-3 第 7 项先验证；可沿用池算法 + 重写渲染壳，不行登记已知差异并在 feature-matrix 标注 |
| M0 13 项中有不达标项（表单库/暗色/命令搜索/动画等） | 每项给出「可行/回退」结论；带备选方案报告，不阻塞其它任务；必要时登记差异 |
| 第三方 UI 库/组件诱惑 | 严格遵守 AGENTS §22 与指引 §2/§3：shadcn-svelte → 项目级自定义（注释原因）→ 第三方须评审记录；禁止替代 UI 库 |
| M2 富文本 / 架构图 / Excel 缺少现成 Svelte 绑定 | M2 前完成技术选型并记录（§7）；优先框架无关核心 + 项目级 Svelte 包装；避免引入第二个 UI 组件库 |
| Python/Pillow 不可用影响图标生成 | 按 §7 请用户确认安装或替代方案；脚本扩展任务仍必须在 M0-10 完成，生成物不得手工伪造 |
| 上线平台操作未完成导致合并后无法访问 | M4-3 清单在合并前逐项确认（§7）；合并前 `CORS_ORIGINS` 与 EdgeOne 环境变量最容易漏（漏填 API 地址会打到 localhost；漏 CORS 会整体拦截） |
| 与 main 漂移/长期分支 | 当前按用户要求单分支完成全部；合并前先同步 main 并重跑全量门禁；每个里程碑提交可独立回溯，squash 合入 |
| 全仓文档站点数量断言/现状表述漏改 | M4-2 清单覆盖 README/website 测试/Dependabot/模板；以 `apps/website` 测试与 grep「四端/五端/六端」核对 |
| 新增依赖评审缺失 | 每次引入前按 AGENTS §15 / §18.10 评审并记录理由/替代方案/跨端影响（写入 progress 或 mechanisms/requirements） |

---

## 9. 参考与移植映射（开工前先读）

- **规则/计划**：`AGENTS.md` §22（Svelte 硬性规则）、§18（全局开发规则）、§10（提交）、§15（依赖版本）、§17（部署）；`docs/plan-java-svelte.md` §6（里程碑）/§7（横切）/§10（已定决策与待确认）；`docs/shadcn-svelte-guide.md`（运行形态、组件纪律、组件映射、13 项 M0 清单）；`docs/feature-matrix.md`（30 行功能与备注口径）；`docs/requirements.md` §4.7 / §7.3 / §12 / §15；`docs/launch-runbook.md`（上线）。
- **React 基准源码**：
  - 纯逻辑/工具/测试（优先平移）：`apps/react/src/lib/*`（api-client、password-validation、permission、menu-utils、tabs-model、notice-datetime、format-date、keepalive-pool、route-access、route-title 等）、`apps/react/src/themes/*`、`apps/react/src/hooks/*`、`apps/react/src/features/**/__tests__`；
  - store 语义参考（需用 Svelte runes 重写）：`apps/react/src/stores/*`（auth / design-theme / dict / language / tabs / displayed-path）；
  - 页面与交互基准：`apps/react/src/features/{account,dashboard,dicts,logs,menus,notice,org,permissions,roles,users,playground}`、`apps/react/src/layouts/admin-layout.tsx`、`apps/react/src/routes/*`；
  - i18n 语言包真源：`apps/react/src/i18n/locales/{zh-CN,en}/*.json`（7 个命名空间）；
  - GUI 冒烟口径：`tests/e2e/smoke.spec.ts`、`playwright.config.ts`、`playwright.prod.config.ts`。
- **可平移脚本参考**：`apps/vue/scripts/sync-locales.mjs`（从 react 同步语言包 + vue-i18n 转义不适用的部分按 Svelte/i18next 改；`@` 转义逻辑需按 i18next 处理）、`apps/react/scripts/check-locales.mjs`、`apps/nest/openapi/openapi.yaml`（契约 v1.14.10）。
- **部署/仓库资产参考**：`.github/workflows/ci.yml`（`app` matrix / `e2e-smoke`）、`.github/workflows/deploy-react.yml`（release 分支模式）、`apps/react/edgeone.json`、`assets/logo/build-assets.py`、`scripts/sync-versions.mjs`、`.github/dependabot.yml`。

---

## 10. 变更记录

| 日期 | 版本 | 说明 |
| --- | --- | --- |
| 2026-12-15 | v0.1 | 初始版本：从 `main@cf709793` 切出 `feat/svelte-frontend`；记录阻塞点评估（工具链/依赖/环境缺口/平台待办）、M0–M4 共 43 项任务清单与进度追踪结构、验证门禁与上线前置事项 |
