# Svelte 前端开发执行文档（阶段 C · Phase 9）

> **状态（2026-12-18 · 已完成并归档）**：阶段一、二、三全部完成。阶段三（Svelte M0–M4 与补收尾，按 2026-12-16 口径一次交付）共 45/45 项任务完成：M0 11/11、M1 13/13（M1-13 随阶段三统一交付）、M2 10/10、M3 6/6、M4 5/5；Playground 10 路由 = 9 页演示 + 1 页不支持提示（2026-12-18 接入 theme-switch-animation 0.8.0 的 Svelte 适配，仅 `react-okr-tree` 为提示页）。2026-12-18 用户验收通过，PR #40 squash 合入 `main`（`f6cebf21`）并首次上线 `svelte.better-admin.cc`；功能矩阵 30 项可适用功能全部 ✅（Playground 保留 `react-okr-tree` 跳过备注）；上线后按 `launch-runbook.md` §8.3 冒烟通过、五端线上只读冒烟 `e2e-prod-smoke` 5 passed。部署期间修复：EdgeOne 构建 Node 由 `22.21.1` 升 `24.18.0`（`jsdom@30.0.1` engines + `engineStrict` → `ERR_PNPM_UNSUPPORTED_ENGINE`）；SPA fallback 由 `200.html` 统一为 `index.html`（EdgeOne 仅把 `/* → /index.html` 当 SPA fallback，`/200.html` 被当普通重写拦截静态资源致白屏）。本文件已按 AGENTS §13 移入 `docs/archive/`。
> **分支记录**：阶段三（上）+（下）共用 `feat/svelte-frontend`（2026-12-15 从 `main@cf709793` 切出）；2026-12-18 随 PR #40 squash 合入 `main`（`f6cebf21`）后已删除，由 `deploy-svelte.yml` 镜像到 `svelte-release` 上线。
> **规则真源**：`AGENTS.md` §7 / §13 / §15 / §16 / §17 / §18 / §22；`docs/archive/plan-java-svelte.md` §6 / §7 / §10；`docs/shadcn-svelte-guide.md`；`docs/feature-matrix.md`。与规则文档冲突时以规则文档为准。
> **用途**：细化阶段 C（M0–M4）的任务清单与验证证据；阶段完成情况、分支与合入安排以 [`plan-java-svelte.md`](plan-java-svelte.md) §3.1 / §3.2 为准，功能完成状态以 [`feature-matrix.md`](../feature-matrix.md) 为准。**每个任务完成后同步勾选并填证据**；每次只按本阶段范围验收，线上收尾在合入后记录。
> **分支与上线安排**：按用户 2026-12-16 明确口径，阶段三（上）+（下）在同一分支 `feat/svelte-frontend` 全部完成（M0–M4）后一次验收、一次合入 `main`、一次部署上线（取代此前两次验收 / 两次合入 / 两次上线安排）；合入须用户明确授权。
> **移植基准**：`apps/react/src`（UI Source of Truth，约 299 文件 / 47k 行）是页面结构、交互、三态、响应式、暗色与数据口径的基准；纯 TS 逻辑连同单测优先平移，页面与组件按 **shadcn-svelte** 重写。Svelte 端默认连接 NestJS API（与 React / Vue 同列），线上域名 `svelte.better-admin.cc`（2026-12-18 已上线）。

---

## 0. 进度追踪规则（每个会话必读）

1. **状态标记**：`[ ]` 未开始 · `[~]` 进行中（在备注写明当前档位/剩余项）· `[x]` 已完成（验收通过才勾）· `[!]` 阻塞/待用户决策（写明原因与需要谁做什么）。
2. **每完成一个任务**：
   - 勾选本文件对应任务，补上「完成记录」（日期 / 提交 hash / 验证命令结果）；
   - 更新 §1「进度总览」的计数与当前里程碑；
   - 同步 `docs/progress.md`（置顶条目，新条目按时间倒序）、`docs/feature-matrix.md`（Svelte 列与统计区、头部说明）、`docs/shadcn-svelte-guide.md`（M0 实测结论 / 组件表补充）、`docs/mechanisms.md`（遇到反直觉框架行为时）、`AGENTS.md` §19（阶段状态变化时）；
   - 按 `AGENTS.md` §10 提交（Conventional Commits 中文描述 + AI trailer，校验见 `ai-commit-trailer` skill）；单次提交单一目的。
3. **里程碑门禁**：每个里程碑结束必须跑通该里程碑全部验证命令（`lint` / `check` / `check-locales` / `test` / `build` / `check:api-types` 等，以 `apps/svelte/package.json` 最终脚本为准）+ CI 全绿；M0–M4 在同一分支连续推进，阶段三全部完成后一次验收、合入、上线；合入前检查与合入后线上检查分开记录，不能用尚未部署的线上结果作为合入前提。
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
| 本机 Node | ✅ 满足 | `v22.23.4`；`@sveltejs/kit@3.5.2` 要求 Node `>=22.17`；CI Node 22 也满足 |
| 本机 pnpm | ✅ 可用 | `12.11.2`；仓库现有 lockfile 均为 v9.0；建议 `apps/svelte` 的 `packageManager` 钉 `pnpm@12.3.4`（与 Nuxt 同线、CI matrix 同值）；`corepack` 本机不可用，不影响直接使用 pnpm |
| npm registry | ✅ 可达 | `pnpm view` 实测可查询；以下版本均可拉取：`@sveltejs/kit@3.5.2`、`@sveltejs/adapter-static@4.0.1`、`shadcn-svelte@1.8.2`、`svelte@5.61.0`、`svelte-check@4.8.0`、`sv@1.10.0`、`@tanstack/svelte-query@5.90.2`、`@tanstack/svelte-table@9.3.2`、`@unovis/svelte@1.8.1`、`@lucide/svelte@1.91.0`、`i18next@27.2.12`、`svelte-sonner@1.2.3`、`sveltekit-superforms@3.1.0`、`mode-watcher@1.1.0` |
| Svelte skills | ✅ 已装 | `.agents/skills/svelte-core-bestpractices`、`svelte-code-writer`、`shadcn-svelte` 均存在（`docs/shadcn-svelte-guide.md` §7） |
| 图像渲染 Chrome | ✅ 有 | `C:\Program Files\Google\Chrome\Application\chrome.exe` 与 Edge 均存在 |
| **Python / Pillow** | ✅ 已解决 | 本机 Python 3.13.14 已安装 **Pillow 13.0.0**；`assets/logo/build-assets.py` 已扩展 svelte 端并成功生成 `static/` 的图标 / webmanifest，字体与五端逐字节一致（2026-12-15） |
| SvelteKit 3 + shadcn-svelte CLI 兼容性 | ⚠ 待 M0-2 实测（非阻塞） | 计划 §8 第 1 项已知风险：CLI 文档仍写 `$lib` / `svelte.config.js` / `vite.config.js`，项目约定 `#lib` / `vite.config.ts`。包元数据正常（`shadcn-svelte@1.8.2` peer `svelte ^5`；`kit@3.5.2` peer `vite ^8`，与计划 Vite 线一致），M0-2 第一优先实测；解决不了带备选方案报告。 |
| 页面保活（多标签） | ⚠ M0-3 给结论（最大工程风险） | Svelte 无 KeepAlive 原语；M0 第 7 项验证，做不了按计划登记为已知差异并在功能矩阵如实标注。 |
| M0 其余实测项（§8 #2–#13） | ⚠ 里程碑内逐项验证 | 见 M0-3 子表；表单项库/暗色切换器版本均可用（#26 待 M0 定稿并登记 requirements §7.3）。 |
| Playground 三依赖 | 已完成（2026-12-17 方案 B；2026-12-18 更新） | `theme-switch-animation@0.8.0` 已提供 `theme-switch-animation/svelte` 适配并接入（第 9 页演示）；`react-okr-tree` 仍无 Svelte 版，保留菜单与路径并展示提示。当前 10 路由为 9 页演示 + 1 页不支持提示（计划 §10 #25）。 |
| M2 尚未定型的库选型 | ⚠ 里程碑内决策 | 公告富文本、架构图可视化、Excel 导出在 Svelte 侧需选框架无关/可评审实现（Vue 用 Tiptap / @vue-flow/core / write-excel-file）；M2 开始前完成选型并记录评审（§7）。 |
| M1 头像裁剪方案 | ⚠ M1-3 实施前评估 | 复核 React 的 Canvas 裁剪与 WebP 输出逻辑；明确 Svelte 裁剪交互的实现与依赖评审，不能因缺少现成绑定省略裁剪功能。 |
| M1 GUI 冒烟依赖 | ⚠ 接入时适配 | 现有 `smoke.spec.ts` 通过 Ctrl+K 命令面板切深色；Svelte 完整命令面板在 M3。M1 应通过 M0 已有主题入口完成深色硬断言，保留其他四端现有断言；M3 再补完整命令面板覆盖。 |
| 上线平台操作 | ❗ 需要用户（阶段三全部完成并合入 `main` 前） | Render `CORS_ORIGINS` 保留原有来源并追加 `https://svelte.better-admin.cc`；EdgeOne Makers 新建项目（根 `apps/svelte`、生产关联 `svelte-release`、配置构建期 `API_BASE_URL`）；DNSPod 加 `svelte` CNAME；最终部署前初始化 `svelte-release` 分支。详见 §7 与 `plan-java-svelte.md` §7.4。 |

### 0.2 本机工作约定

```bash
cd /e/personal-project/better-admin
# 本机 Node/pnpm 直接用；Svelte 应用依赖独立安装（仓库不做 workspace）
# 开发端口 5175（5173=React、5174=Vue 已占且 strictPort）
# 默认连接本地 NestJS：http://localhost:3000/api
```

- 本地 API 依赖 NestJS（在 `apps/nest` 使用已有的 `start:dev:secrets` 脚本注入配置，或复用已启动实例）；涉及写操作的验收使用隔离测试库。Svelte 端仅需公开配置，不需要服务端 secrets。
- 运行任何 Svelte 命令前先读对应技能与官方文档（AGENTS §22）；本机无 Docker 时数据库相关验证沿用现有本地隔离 PG 方案（如需要）。
- `apps/svelte/package.json` 的 `packageManager` 与 `.github/workflows/ci.yml` matrix 的 `pnpm` 值保持一致（建议 `12.3.4`）。

### 0.3 分阶段验收与上线标准

**共用门禁**：`apps/svelte` 的 `lint`、`svelte-check`、`check-locales`、`test`、`build`、`check:api-types`（脚本名以最终 `package.json` 为准）全绿；受影响端的检查与 CI `gate` 全绿；所交付页面的结构、交互、三态、响应式、暗色、中英切换、路由守卫与 React 基准一致（功能对齐优先于像素级）。

| 交付阶段 | 合入前验收 | 合入后上线验收 | 完成后允许做什么 |
| --- | --- | --- | --- |
| 阶段三（上）：M0 + M1（合并交付） | 功能自检、共用门禁与 Svelte GUI 冒烟通过；验收报告问题修复完成；首发文档与部署配置完成（已达成，2026-12-16） | 随阶段三（下）完成后统一首次部署 `svelte.better-admin.cc`（不再单独上线） | 同分支继续 M2–M4（待用户指令），不单独合入 / 上线 |
| 阶段三（下）：M2–M4（合并交付） | 阶段三（上）+（下）全部功能自检、共用门禁与验收修复通过；CI 五个前端 GUI 冒烟通过（含 Svelte Ctrl+K 命令面板）；贯穿测试与功能矩阵核对完成（30 项可适用功能已实现 🔧 含 Playground，上线后 Playground 转 ✅ 并保留跳过备注）；收尾文档完成；验收已通过，待用户明确授权合入（M4-4） | 一次部署 `svelte.better-admin.cc`；深链刷新、登录 / 演示登录 / 会话恢复 / 登出、主题切换与线上只读冒烟通过；复跑五个前端线上只读冒烟；功能矩阵 30 项转 ✅（Playground 保留跳过备注）；记录部署与验证证据 | 全计划完成后按 AGENTS §13 归档过程文档 |

**当前完成情况**：阶段三（上）M0 + M1 已完成实现、本地自检与验收修复（2026-12-16）；阶段三（下）M2、M3 已完成实现、本地门禁与文档回写（2026-12-16，M2 10/10、M3 6/6）；M4-1 Playground 10 路由（9 页演示 + 1 页不支持提示）与两处键盘排序完成、M4-2 文档与全仓现状复核、M4-3 上线配置核对已完成，验收报告问题修复与文档口径同步完成（2026-12-16，19 文件 152 用例；2026-12-17 补 Playground 单测至 23 文件 163 用例；2026-12-18 接入 theme-switch-animation 0.8.0 的 Svelte 适配，七门禁、svelte-autofixer 与 GUI / Playwright 冒烟通过）。**2026-12-18 验收通过，PR #40 squash 合入 `main`（`f6cebf21`）并首次上线 `svelte.better-admin.cc`；M4-4 与 M4-5 均已完成，功能矩阵 30 项全部 ✅，文档已归档**。

---

## 1. 进度总览

| 交付阶段 | 范围 | 当前完成情况 | 验收 / 合入 / 上线 |
| --- | --- | --- | --- |
| 阶段一 | A0–A3 契约基建 | ✅ 全部完成 | 已验收并合入 `main@b1687468`（2026-12-13），部署与线上冒烟完成 |
| 阶段二 | B0–B5 Java 后端及验收补修 | ✅ 全部完成 | 已验收并合入 `main@cf709793`（2026-12-15）；Java 不部署 |
| 阶段三（上） | M0 + M1 | ✅ 实现、自检与验收修复完成（2026-12-16；M1-1～M1-12 完成，2026-12-18 统一验收通过，M1-13 已完成） | 已随阶段三（下）于 2026-12-18 合入 `main` 并首次上线 |
| 阶段三（下） | M2–M4 | ✅ M2、M3 完成（16/16）；M4-1～M4-3 完成（19/21）；M4-4/M4-5 完成（21/21），含验收修复与 2026-12-17 补收尾 | 2026-12-18 验收通过，已合入 `main`（`f6cebf21`）并首次上线，M4-5 归档完成 |

下表追踪 Svelte 的具体任务；交付阶段安排见主计划 §3.1。

| 里程碑 | 内容 | 任务数 | 已完成 | 状态 |
| --- | --- | --- | --- | --- |
| **M0** | 工程基建与骨架 + 13 项技术验证 | 11 | 11 | ✅ 自检通过并完成验收修复（2026-12-16；功能矩阵 5 行 ✅） |
| **M1** | 认证、我的账户、六个核心管理模块 + GUI 冒烟 + 首次上线（并入阶段三统一次上线） | 13 | 13 | ✅ M1-1～M1-12 已实现、自检并完成验收修复（2026-12-16）；M1-13 随阶段三于 2026-12-18 验收通过并已合入上线 |
| **M2** | 组织中心 8 项 + Dashboard | 10 | 10 | ✅ 已实现并通过本地七门禁（2026-12-16，10/10；功能矩阵 9 行 ✅） |
| **M3** | 偏好设置、多标签、列设置、命令面板、路由过渡、门禁回写 | 6 | 6 | ✅ 已实现并通过本地七门禁（2026-12-16，6/6；功能矩阵 5 行 ✅） |
| **M4** | Playground（可选）、文档收尾、上线准备与最终验收 | 5 | 5 | ✅ M4-1/M4-2/M4-3 已完成；M4-4 合入上线与 M4-5 归档完成（2026-12-18） |
| **合计** | | **45** | **45** | |
| **贯穿** | 前端纯逻辑回归测试 / 文档与进度同步 / 依赖评审（持续） | — | — | 持续 |

> Svelte 功能矩阵目标：M0 完成 5 项 → M1 后 14 项 → M2 后 23 项 → M3 后 28 项 → M4 后 30 项终态全部 ✅（Playground 保留跳过备注）（`docs/feature-matrix.md` 口径）。
> 当前里程碑：**阶段三全部完成（45/45）并归档（2026-12-18）**——M0–M4 全部实现并通过验收；PR #40 squash 合入 `main`（`f6cebf21`）并首次上线 `svelte.better-admin.cc`；功能矩阵 30 项 ✅（含 Playground 9 页演示 + 1 页不支持提示，保留 `react-okr-tree` 跳过备注）；线上冒烟与五端只读冒烟通过。

---

## 2. M0 — 工程基建与骨架（11 项任务，含 13 项技术验证）

**里程碑验收**：build / `svelte-check` / ESLint / 测试全绿并接入 CI；未登录访问受保护路由被拦截；深链刷新 200；明暗与中英切换生效；13 项验证均有结论并回写 `shadcn-svelte-guide.md` §8 / `mechanisms.md`。

| 编号 | 任务 | 状态 | 验收 / 证据 |
| --- | --- | --- | --- |
| M0-1 | **脚手架与 SPA 模式**：`npx sv create`（TypeScript，按 `svelte-code-writer` 官方文档核对 SvelteKit 3 写法）；`vite.config.ts` 配置 `@sveltejs/adapter-static` 与 `fallback`（不用 `index.html` 作 fallback）；根 `+layout.ts` `export const ssr = false`；`#lib` 导入别名；`src/env.ts` `defineEnvVars`（见 M0-8）；端口 5175 + `strictPort`；仓库内无 `+server.ts` / `+page.server.ts` / `+layout.server.ts` / `server/` | [x] | 2026-12-15：`vite.config.ts` adapter-static `fallback: '200.html'`、`server.port 5175` / `preview.port 4175` 均 strictPort；`+layout.ts` `ssr = false`；`#lib` imports；`src` 下无服务端文件。`pnpm build` 通过、产物含 `build/200.html`；`pnpm preview` 深链 `/settings/users`、`/403`、`/does-not-exist` 均 200 |
| M0-2 | **shadcn-svelte 初始化**：`npx shadcn-svelte@latest init`（`components.json` 别名配成 `#lib`，必要时按官方文档/manual 处理 CLI 与 SvelteKit 3 的差异）；按组件优先级 `add` 基础组件（Button/Input/Field/Dialog/AlertDialog/DropdownMenu/Select/Sidebar/Tabs/Card/Table/Badge/Avatar/Checkbox/Sheet/Command/Alert/Empty/Skeleton/Spinner/Separator/Textarea/Sonner 等）；vendor 件不手改（确需修改文件头注明） | [x] | 2026-12-15：`components.json` 的 aliases 全部配成 `#lib`（另含 Switch / Tooltip / Popover / Collapsible / Breadcrumb / ScrollArea / InputGroup / Label）；拷入件内部统一 `#lib/utils.js` 导入；`pnpm check`（svelte-check 4.8.0）0 error；指引 §8 #1 结论已回写 |
| M0-3 | **13 项 M0 技术验证全部出结论**：逐项见下方子表，结论回写 `shadcn-svelte-guide.md` §8、反直觉项写 `mechanisms.md`、`requirements.md` §7.3（表单库/暗色切换器定稿） | [x] | 2026-12-15：13/13 有结论（指引 §8）；反直觉结论见 `mechanisms.md` §59；表单定稿 Zod + `Field`、暗色定稿 `mode-watcher` 已登记 requirements §7.3 |
| M0-4 | **契约类型与 API 类型别名层**：与 React/Vue 同口径安装 `openapi-typescript`（精确锁 `7.13.0`）并配 `gen:api-types` / `check:api-types`（读 `apps/nest/openapi/openapi.yaml`，生成物入库，CI 防漂移）；`src/lib/api-types.ts` 作为别名层（手写基建类型 + 契约派生别名），接入 `api-types.generated.ts` | [x] | 2026-12-15：`openapi-typescript@7.13.0` 锁版；`gen:api-types` / `check:api-types` 已配；`api-types.generated.ts` 入库、`api-types.ts` 别名层；`pnpm check:api-types` 无 diff；契约 v1.14.10 |
| M0-5 | **API 客户端、认证状态与路由守卫**：`lib/api-client`（信封解包、错误 code 本地化、Bearer token、401 单次刷新 + 并发请求去重/重放保护，对齐 React `src/lib/api-client.ts` 行为）；认证 store（Svelte 5 runes，`*.svelte.ts`；localStorage 持久化/恢复，登出清理）；路由白名单与守卫（未登录 → `/sign-in?redirect=`，错误页登录要求与 React/Vue 一致）；错误页 403/404/500 全屏页 + catch-all 404；异常页菜单 `/exception/*`（全宽 embedded 展示，`FULL_WIDTH` 规则） | [x] | 2026-12-15：`api-client.ts`（401 单次刷新 + 并发去重 + demo-readonly 本地化）、`auth-store.svelte.ts`、`route-access.ts` / `(app)/+layout.ts` 守卫、403/404/500 全屏 + `[...rest]` 404、`/exception/*` 菜单；`pnpm check` / `test`（17 用例）通过；未登录访问受保护路由 → `/sign-in?redirect=`；错误页位于 `(app)` 组同样要求登录 |
| M0-6 | **全站 i18n（zh-CN/en）**：`i18next` 27.2.12 + 响应式封装（语言切换即时重渲染）；复用 React 七个命名空间语言包（`apps/react/src/i18n/locales`）；平移 `sync-locales` / `check-locales` 口径（`sync-locales` 写复制脚本；`check-locales` 校验键对齐与缺失）；语言持久化（localStorage）、文档标题随语言切换 | [x] | 2026-12-15：`i18n/reactive.svelte.ts` 响应式桥 + `language-store.svelte.ts` 持久化；`sync-locales.mjs` 复制 + `check-locales.mjs` 比对 14 文件通过；浏览器实测中英切换即时更新 h1 / 标题、刷新保持（指引 §8 #5） |
| M0-7 | **主题系统（明暗）**：shadcn-svelte 默认 CSS 变量与 `.dark` 机制；三态 system / light / dark；首屏防闪烁；切换即时生效（M0 实测 `mode-watcher@1.1.0` 或等价实现并定稿）；不移植 React token、不建映射层 | [x] | 2026-12-15：定稿 `mode-watcher@1.1.0`（根布局 `<ModeWatcher />` + `theme-mode-switcher.svelte` 三态）；浏览器实测切深色后 `html.dark` 生效、刷新保持；未移植 React token（指引 §8 #4） |
| M0-8 | **公开环境变量**：`src/env.ts` 用 `defineEnvVars` 声明 `API_BASE_URL`、`APP_NAME`、`APP_DESC`、`DOCS_URL`、`BLOG_URL`（**无前缀**；在 AGENTS §9 登记 Svelte 例外），`public: true` / `static: true`；业务从 `$app/env/public` 导入；默认 API `http://localhost:3000/api`，未传/缺省有明确提示；`.env.example`；`vite build` 构建期内联 | [x] | 2026-12-15：`src/env.ts` 5 变量（public + static，无前缀）+ `#lib/env.js` 包装；缺省回退默认值并打印 `[env] ... 未设置，使用默认值`；`.env.example`；构建产物 chunk 内联 `http://localhost:3000/api`（指引 §8 #12；AGENTS §9 例外登记） |
| M0-9 | **布局骨架与基础 UI 综合件**：按 React `layouts/admin-layout.tsx` 与块级结构实现侧边栏（shadcn `Sidebar.*`：折叠/offcanvas/icon、移动端 `openMobile`）、顶栏（面包屑/搜索/通知占位/语言/主题/用户菜单）、菜单树来自 `/menus`（可见性过滤、父级展开、图标 `@lucide/svelte`）、路由标题与 Document title、Toast（`svelte-sonner`）、三态综合件（Empty/Skeleton/Spinner/Alert）、全宽页面白名单；异常页菜单结构 | [x] | 2026-12-15：`app-sidebar.svelte`（折叠 icon/移动端/菜单树/骨架）、`app-header.svelte`（面包屑/搜索占位/语言/主题/用户菜单）、`app-root.svelte`（路由标题 document.title）、Sidebar / Breadcrumb / DropdownMenu / Avatar / Sonner / Empty / Skeleton / Spinner / Alert 组件就位；`FULL_WIDTH_ROUTES` 白名单；异常页 `/exception/*` 三页；`pnpm check` / `lint` / `build` 通过 |
| M0-10 | **仓库接入与发布准备**：`apps/svelte` `package.json`（`packageManager` 与 CI 一致）、`.env.example`、README；CI `app` 矩阵加 Svelte 组合（`lint` / `check-locales` / `check:api-types` / `typecheck` / `test` / `build`，更新组合数注释）；Dependabot npm `/apps/svelte`；`edgeone.json` 的 rewrite 目标与实际 fallback 产物一致（install / build 命令钉 pnpm@12.3.4，与 package.json 一致）；`deploy-svelte.yml` 仿 React 的 release 分支模式，`svelte-release` 初始化放在 M1-13 首次上线准备；扩展 `assets/logo/build-assets.py` 并生成与 Svelte 静态目录一致的图标 / webmanifest / 字体资产及 head 声明（Python / Pillow 缺口见 §0.1）；Nest 本地 CORS 补 5175（内置白名单同步补 `https://svelte.better-admin.cc`，与 React / Vue 一致）并同步 `.env.example` 的本地端口注释（当前漏列 3100）；确认 `sync-versions` 覆盖新 package.json；本地端口说明在本阶段同步，首发 README / 文档站在 M1-12 完成 | [x] | 2026-12-15：`package.json` `packageManager: pnpm@12.3.4`、`.env.example`、`README.md`；CI `app` 矩阵 +6 组合（注释 26 → 32）；Dependabot npm `/apps/svelte`；`edgeone.json` rewrite `/* → /200.html`、pnpm 12.3.4；`deploy-svelte.yml`（mirror `main` → `svelte-release`）；`build-assets.py` 扩展 svelte（Pillow 13.0.0 已装，`static/` 图标 / webmanifest / 字体生成，`app.html` head 声明）；Nest `main.ts` 白名单补 5175 + svelte 域名、`.env.example` 注释补 5175 / 3100 与 svelte 域名；`sync-versions` 动态枚举 `apps/*` 自动覆盖；`pnpm lint` / `check` / `check-locales` / `check:api-types` / `test` / `build` 六绿 |
| M0-11 | **M0 门禁与文档回写**：`lint` / `check`（svelte-check）/ `check-locales` / `test` / `build` / `check:api-types` 与 CI 全绿；progress 记录 M0 自检完成；功能矩阵 Svelte 列 5 行登记 🔧 并注明「M0 自检通过，待 M1 首次上线」，M1-13 上线验证后再转 ✅；回写组件指引 §8 实测结论、mechanisms 与 AGENTS §19 | [x] | 2026-12-15：六门禁全绿（eslint 0 error；svelte-check 0 error 0 warning；check-locales 14 文件一致；check:api-types 无 diff；Vitest 3 文件 / 17 用例通过；build 通过）；功能矩阵 5 行 🔧；progress 置顶条目、指引 §8 v0.5、mechanisms §59、AGENTS §9 / §19 已回写；CI 矩阵随分支推送验证 |

### M0-3 子表：指引 §8 的 13 项技术验证（每项独立结论）

| # | 验证事项 | 状态 | 结论 / 证据（回写指引 §8） |
| --- | --- | --- | --- |
| 1 | `shadcn-svelte` CLI 在 SvelteKit 3 下初始化（`#lib` 别名、`vite.config.ts`） | [x] | 可行：`components.json` aliases 全配 `#lib`，拷入件导入正确，svelte-check 0 error |
| 2 | SPA 模式构建（fallback 页、深链预览、无服务端文件） | [x] | 可行：`build/200.html`；preview 深链 200；无服务端文件 |
| 3 | 表单校验方案（`sveltekit-superforms` 候选；能复用 Zod schema + `Field` 校验态） | [x] | 回退定稿：Zod 4 + `Field`（不引 `sveltekit-superforms`，SPA 无服务端承载）；登录页已用 |
| 4 | 暗色模式切换器（`mode-watcher` 候选；system/light/dark 三态） | [x] | 可行，定稿 `mode-watcher@1.1.0`：三态 + 刷新保持 |
| 5 | `i18next` 响应式封装 + 接入 `sync-locales` / `check-locales` | [x] | 可行：`$state.version` 桥接，中英切换即时生效，14 文件一致 |
| 6 | 命令面板中文搜索（`Command` 过滤中文/拼音前缀可命中） | [x] | 可行：中文按字符评分命中（0.99 / 0.17）；拼音经 `keywords` 命中（0.891 / 0.9） |
| 7 | 页面保活（多标签页）方案结论（记入 `mechanisms.md` 或登记已知差异） | [x] | 可行方案：Svelte 5 `mount()` / `unmount()` 实例池（M3 实现；结论记入 `mechanisms.md` §59） |
| 8 | 路由过渡动画（`onNavigate` 返回 Promise 配合 `document.startViewTransition`，9 预设 / 3 档速度 / reduced-motion 降级） | [x] | 可行：官方文档核实 + `app-root.svelte` 基础编排；降级已处理；9 预设 / 3 档在 M3 以 CSS 变量落地 |
| 9 | DataTable 组合件对接 `@tanstack/svelte-table`（列显隐/排序/分页/行选择） | [x] | 可行：v9 `createTable` + `tableFeatures` + `FlexRender`，table-core 含 sorting / pagination / selection；M1-4 落地 |
| 10 | 偏好设置九项落到 shadcn-svelte CSS 变量并持久化 | [x] | 可行：九项均可走 CSS 变量 / `data-*` 属性 + localStorage；M3 落地 |
| 11 | 演示场依赖决策（Playground 三依赖） | [x] | 2026-12-17 用户确认方案 B：10 路由完成；2026-12-18 接入 theme-switch-animation 0.8.0 的 Svelte 适配，当前为 9 页演示 + 1 页不支持提示（仅 react-okr-tree） |
| 12 | 公开环境变量（`defineEnvVars`；构建期内联与缺省提示） | [x] | 可行：产物 chunk 内联默认 API 地址；缺省打印提示；`.env.example` |
| 13 | 本地开发端口 5175 + Nest CORS 白名单 + 文档端口表 | [x] | 已落地：5175 / 4175 strictPort；Nest 白名单 + svelte 域名；`.env.example` 注释；文档站端口表随 M1-12 |

---

## 3. M1 — 认证、我的账户、六个核心管理模块与 GUI 冒烟（13 项任务；首次上线随阶段三统一交付）

**验收口径（2026-12-16 调整）**：M0 + M1 已完成实现、对照 React 基准的逐页自检、本地六门禁与验收报告问题修复；`tests/e2e` Svelte 目标本地通过；首发文档与上线准备完成。按新口径，阶段三（上）+（下）全部完成后一次验收、一次合入 `main`、一次部署上线；M1-13 随阶段三统一执行，不单独首次上线。

| 编号 | 任务 | 状态 | 验收 / 证据 |
| --- | --- | --- | --- |
| M1-1 | **认证（登录/登出/刷新/me）**：登录页结构/表单校验/记住我/错误提示对齐 React；登录 / 刷新轮换 / 登出（撤销 refresh token）/ 会话恢复；401 自动刷新与并发去重；登出后清理与跳转；路由守卫与 `/menus` 可见性联动 | [x] | 2026-12-15 本地自检通过（待 M1-13 验收上线）：`api-client.ts`（401 单次刷新 + 并发去重）、`auth-store.svelte.ts`（rememberMe 长短会话、refresh 内存/持久化策略、logout 本地先清 + 5s 尽力撤销）、`sign-in/+page.svelte`（表单校验 + 记住我 + 安全回跳）、`(app)/+layout.ts` 路由守卫 + `/menus` 可见性 403；本地登录 / 刷新轮换 / 登出 / 会话恢复链路实测通过 |
| M1-2 | **演示模式（快捷登录 / 只读守卫）**：登录页「管理员 / 随机用户」快捷登录按钮（`POST /auth/demo-login` kind admin/random）；`DEMO_READONLY` 403 错误本地化 toast 提示（不新增错误弹窗）；演示模式关闭时按钮行为/隐藏规则对齐 React | [x] | 2026-12-15 本地自检通过：登录页两种快捷登录按钮（管理员 / 随机用户）走 `authStore.demoLogin`，短会话 rememberMe=false；`DEMO_READONLY` → `errors.api.demoReadonly` 本地化 toast；API 404 时按钮错误按错误 toast 呈现（与 React 对齐） |
| M1-3 | **我的账户（资料/邮箱/密码/头像）**：双 Tab 六卡结构对齐 React；资料编辑（昵称/手机/标签/个人链接前缀剥离与校验/网站）；邮箱修改（当前密码确认）；改密（密码策略预检 + `PASSWORD_*` 错误映射 + 成功后清会话跳登录）；复核现有 Canvas 裁剪逻辑并明确 Svelte 裁剪交互方案，新增依赖先评审；完成头像裁剪 256×256 WebP 上传 / 删除（multipart 字段名 `file`，`AVATAR_*` 错误映射）；资料变更后 auth-store 快照与侧边栏同步 | [x] | 2026-12-15 本地自检通过：`features/account/*` 六卡（账号信息 / 资料 / 个人链接 / 头像 / 邮箱 / 密码）+ 双 Tab；`crop-image.ts` 平移/缩放/旋转与 256×256 WebP 输出，`avatar-crop-dialog.svelte` 用原生 Pointer Events 实现交互（**无新增依赖**，方案记入 `shadcn-svelte-guide.md` §8.1 / `mechanisms.md` §60）；`AVATAR_*` / `PASSWORD_*` / 邮箱占用错误映射；资料变更同步 `authStore.setUser`；`password-validation` 单测平移（10 用例）+ `profile-links` |
| M1-4 | **DataTable 基础组合件与列表层**：基于 `@tanstack/svelte-table` + shadcn `Table` 搭 DataTable（排序/分页/行选择/搜索/骨架/空态/加载/错误重试三态）；列表 query/store 组合式（对齐 React `use-list-query` / `create-list-store` 的语义：queryKey、缓存隔离、搜索提交、分页参数）；列设置留到 M3 | [x] | 2026-12-15 本地自检通过：`components/common/data-table/*`（`createTable` + `appTableFeatures` + `FlexRender`、分页/选择/搜索/排序工具栏、骨架/空态/错误三态）+ `lib/list/use-list-query.svelte.ts`、`create-list-store.svelte.ts`；单测 `pagination.test.ts`、`create-list-store.test.ts`、`use-list-query.test.ts` 通过 |
| M1-5 | **用户管理**：CRUD、状态切换、重置密码、批量删除、关联角色/部门/岗位表单（含校验/长度/密码策略/主岗约束）、超级管理员保护错误映射、列表筛选/排序/分页对齐 React | [x] | 2026-12-15 本地自检通过：`features/users/*`（列表筛选/搜索/排序/分页、CRUD 表单含角色/部门/岗位关联与主岗约束、状态切换、重置密码、单删/批量删除、保护规则前端禁用 + 错误映射含 `SUPER_ADMIN_*` / `PASSWORD_*`）；`user-protection.ts` 单测（与 React 同口径） |
| M1-6 | **角色管理**：CRUD（code 锁定）、菜单授权树与提交/回显、`super_admin` 保护（`SUPER_ADMIN_ROLE_PROTECTED` 等错误映射）、关联用户列（头像堆叠 ≤3 + +N）与分页名单抽屉（`GET /roles/{id}/users`） | [x] | 2026-12-15 本地自检通过：`features/roles/*`（CRUD + code 编辑锁定 + 菜单授权树回显/提交 + `SUPER_ADMIN_ROLE_PROTECTED` 映射 + 关联用户头像堆叠与 `RoleMembersDrawer` 分页名单）；`menu-tree-utils` 单测通过 |
| M1-7 | **权限管理（只读）**：10 位掩码权限字典只读列表（label/bits/icon），与契约 `/permissions` 对齐（含 EXPORT 中文 label 等既有口径） | [x] | 2026-12-15 本地自检通过：`features/permissions/permissions-page.svelte` 只读表格（label / bits / icon，权限点名称按 React 端 i18n 映射，含 EXPORT 中文口径） |
| M1-8 | **菜单管理**：树形 CRUD、add-child、搜索、父级防环、`MENU_*` 错误映射、图标选择、表单校验（i18nKey 正则/to 唯一等）对齐 React | [x] | 2026-12-15 本地自检通过：`features/menus/*`（树形表格展开/搜索、新增/编辑/添加子菜单/删除、父级防环、图标选择、`MENU_*` 错误映射、i18nKey/to/permissions 校验）；`menu-tree-utils.test.ts` 通过 |
| M1-9 | **字典管理**：类型 + 项双栏 CRUD、选中类型派生与回退、保存回填业务字典缓存（dict-store 等价实现）、排序/启用禁用、`DICT_*` 错误映射 | [x] | 2026-12-15 本地自检通过：`features/dicts/*` 双栏类型/项 CRUD、选中类型派生与回退、保存后写入 `stores/dict-store.svelte.ts` 并可经 `/dict/items` 失效刷新、排序/启用禁用、`DICT_*` 错误映射 |
| M1-10 | **日志管理**：列表（类型筛选以字典 `log_type` 为真源/内置枚举降级、搜索/分页/排序）、详情（JSON detail 展示）、批量删除（ids 校验/上限/错误码） | [x] | 2026-12-15 本地自检通过：`features/logs/*`（类型筛选取字典 `log_type` 并降级内置枚举、搜索/分页/排序、详情抽屉展示 JSON detail、单删/批量删除带 ids 校验与上限、错误映射）；`log-type.test.ts` 通过 |
| M1-11 | **GUI 冒烟接入与 M1 门禁/文档**：`tests/e2e/playwright.config.ts` 加 `svelte` 项目（独立预览端口，如 4175 或按约定），CI 构建期 `API_BASE_URL` 指向本地 Nest 并放行该预览来源；`smoke.spec.ts` 兼容 shadcn-svelte 可访问名称，Svelte 通过 M0 主题入口切深色且保留硬断言，其余四端原断言保留；本阶段功能自检通过后在矩阵登记待上线，M1-13 首次上线后累计 14 行转 ✅；回写 progress / guide / mechanisms 与门禁证据 | [x] | 2026-12-15 本地自检通过：`playwright.config.ts` 加 `svelte`（4175）；`smoke.spec.ts` Svelte 走页头「主题模式」→「深色」硬断言（其余四端 Ctrl+K 命令面板保留）；CI `e2e-smoke` 安装/构建 `apps/svelte`（构建期 `API_BASE_URL=http://localhost:3010/api`）、起 4175、`CORS_ORIGINS` 追加 4175、`--project=svelte`；`ci.yml` `app` 矩阵 M0 已含 Svelte 6 组合；本地 `pnpm exec playwright test --config e2e/playwright.config.ts --project=svelte` **1 passed**（3.6s）；Svelte 六门禁全绿（lint / check 0 error / check-locales 14 文件 / check:api-types 无 diff / test 9 文件 48 用例 / build 通过）；功能矩阵 14 行 🔧、progress / 指引 §8.1 / mechanisms §60 已回写；CI 实跑待推送后确认 |
| M1-12 | **首次上线文档与对外口径**：按主计划 §7.5 更新 README、文档站介绍 / 架构 / 快速开始 / 端口 / 功能矩阵说明、文档站演示站数量断言、PR / issue 模板、`SECURITY.md`、`CONTRIBUTING.md`、AGENTS / requirements / GLOSSARY 的现状指针（含 AGENTS §17 的部署分工与 `svelte-release` 分支说明）；`launch-runbook.md` 新增 Svelte 上线章节并补相关总表；注明 M0 + M1 已交付范围、M2–M4 待开发，不提前宣称功能全量对齐 | [x] | 2026-12-15：README.md / README.zh-CN.md 补 Svelte 技术栈、在线表与文档入口；PR / issue 模板补 Svelte / Java 端选项；SECURITY / CONTRIBUTING 更新；AGENTS §3/§4/§6/§8/§16/§17/§18/§19/§22 同步（含平台分工、`svelte-release`、`/* → /200.html` 回退说明）；requirements 现状指针；GLOSSARY；`launch-runbook.md` 新增 `## 8 · Svelte` 并更新 §0.1 / §0.5 / §1.1 CORS；文档站：`lib/site.ts` DEMOS + 测试断言 4 → 5、`stack-icons.tsx` 加 Svelte 图标（Simple Icons）、首页/栈表/FAQs/`index.mdx` / `feature-matrix.mdx` / `roadmap.mdx` / `quick-start.mdx` / `repo.mdx` / 架构页 / UI 规范 / 新增 `frontends/svelte.mdx` 与 `llms.txt`，均注明 M0 + M1 已交付、M2–M4 待开发；`apps/website` `lint` / `typecheck` / `test`（2 文件 9 用例）/ `build`（20 页）全绿 |
| M1-13 | **阶段三验收、首次合入与上线（并入阶段三统一交付）**：按 §0.3 与 §7 核对上线平台准备、`svelte-release`、部署配置；线上只读冒烟配置加入 Svelte 目标；随阶段三（下）M2–M4 全部完成后提交阶段三整体验收清单，得到明确合入授权后 squash 合入 `main`；部署后验证域名 / API 地址 / CORS / 深链 / 登录链路 / 主题与原四端冒烟，回写阶段完成状态和部署证据 | [x] | 2026-12-18 已完成：随 PR #40 合入 `main`（`f6cebf21`）并首次上线 `svelte.better-admin.cc`；平台操作（Render `CORS_ORIGINS`、EdgeOne 项目 / Node `24.18.0` / SPA fallback `index.html`、DNSPod CNAME、`svelte-release` 自动初始化）与 §8.3 冒烟、五端 `e2e-prod-smoke`（5 passed）全部通过。历史：2026-12-16 口径调整：阶段三（上）+（下）合并为一次验收 / 合入 / 上线。已准备：`playwright.prod.config.ts` 与 `e2e-prod-smoke.yml` 已加 `svelte` 目标（上线后启用）；`launch-runbook.md` §8 上线步骤与冒烟清单就绪；**待阶段三（下）完成后**：随阶段三整体验收与用户授权合入 `main` 后执行平台操作（Render `CORS_ORIGINS` 追加、EdgeOne 新建项目 + 环境变量、DNSPod CNAME、初始化 `svelte-release`）与首次上线、线上冒烟及状态回写 |

M1-11 的主题步骤通过 M0 已有的主题入口完成深色硬断言，并保留其他四端现有命令面板断言；完整命令面板仍在 M3 实现。阶段三（上）+（下）共用 `feat/svelte-frontend`：M2–M4 待用户指令在同一分支继续，全部完成后一次验收、合入、上线；原计划的 `feat/svelte-m2-m4` 不再新建。

---

## 4. M2 — 组织中心 8 项 + Dashboard（10 项任务）

**里程碑验收**：功能矩阵 Svelte 列 M2 9 行登记 🔧（累计 23 项已实现，待阶段三整体上线转 ✅）；全门禁与 CI 绿；组织中心与 Dashboard 逐页对照 React 基准（含 M2 选型评审记录）。

| 编号 | 任务 | 状态 | 验收 / 证据 |
| --- | --- | --- | --- |
| M2-1 | **组织管理**：左树右表（`/org/depts` 树 + 列表）、CRUD、拖拽排序（`PATCH /org/depts/sort`）、负责人选择、搜索/筛选/分页、全宽/空态/三态对齐 React | [x] | 2026-12-16 本地自检通过（待阶段三统一验收上线）：`features/org/dept-tree*.svelte`（递归树 + 原生 HTML5 DnD 同级拖拽 + 键盘步进重排 + 停用置灰）、`dept-form-dialog.svelte`（负责人滚动加载 / 父子防环 / 校验）、`depts-page.svelte`（左树右表 / 搜索 / 筛选 / 分页 / 三态 / `DEPT_*` 错误映射）；`dept-tree-utils.test.ts` 8 用例通过 |
| M2-2 | **岗位管理**：CRUD（所属组织/分类/职级/状态）、组织树筛选、在职成员穿透抽屉（`GET /org/posts/{id}/members` 分页） | [x] | 2026-12-16 本地自检通过：`features/org/post*.svelte`（CRUD、类别三选一、职级、组织树筛选、`DeptTreeSelect`、`post-members-drawer.svelte` 分页成员抽屉、`POST_*` 错误映射） |
| M2-3 | **人员通讯录**：组织树筛选 + 关键词 + 在职状态筛选 + 服务端分页；`?deptId=` URL Query 双向同步；主岗/部门路径展示；三态 | [x] | 2026-12-16 本地自检通过：`directory-page.svelte`（组织树 + 关键词 + 在职状态 + 服务端分页；`SvelteURLSearchParams` 回写 `?deptId=`；主岗 / 部门路径；三态）；导出按钮按 EXPORT 位门控（导出实现见 M2-8） |
| M2-4 | **公告管理**：富文本编辑（Svelte 选型先评审并记录：优先框架无关实现或官方 Svelte 集成；不使用替代 UI 组件库）、范围选择三粒度（部门/岗位/人员）、定时发布、撤回、详情抽屉、已读人员头像堆叠列、已读/未读名单（分页/加载更多）、一键催办、错误码映射 | [x] | 2026-12-16 本地自检通过：选型 Tiptap v3（`@tiptap/core` / `starter-kit` / `pm` 3.34.0）+ DOMPurify 3.5.0，记录见 §7 / 指引 §6 / `requirements.md` §7.3；`rich-text-editor.svelte`、`notice-scope-selector.svelte` + `scope-picker.svelte`（Tabs 三粒度多选 / 停用禁选 / 分页加载更多）、`notice-form-dialog.svelte`（zod 校验 / 定时发布 / 编辑回填）、`notice-detail-drawer.svelte`（已读未读名单分页加载更多 / 一键催办 / 消毒后 `{@html}`）、`notices-page.svelte`（已读人员头像叠放 ≤3 + `+N`、已读率、操作可见性）；`NOTICE_*` 错误映射；`sanitize.test.ts` / `read-stats-paging.test.ts` / `notice-datetime.test.ts` 通过 |
| M2-5 | **我的公告**：左列表右详情（`?noticeId=` 驱动选中）、阅读状态筛选 + 标题搜索 + 分页、置顶标签、发布人 UserInfo、进入详情记已读、动态标题/tab 标题规则对齐 React | [x] | 2026-12-16 本地自检通过：`my-notices-page.svelte`（双栏 / `?noticeId=` URL 双向同步 / 自动选中首条 / 已读后失效 `['my-notices']` 与 `['notifications']` / prev-next / 分页）；`notice-detail-page.svelte`（独立详情路由 `/org/notices/:id`）；**动态标题 / tabs meta 同步待 M3-2 tabs store 完成后接入**（当前页面标题随路由静态键） |
| M2-6 | **站内信通知**：Header 铃铛 + 未读数（60s 轮询）、未读/全部筛选、类型图标/未读点、标记已读/全部已读、链接跳转 `/org/notices/:id`（登录可达的消费路由，不走菜单权限） | [x] | 2026-12-16 本地自检通过：`notice-bell.svelte`（铃铛 + 未读 Badge `99+` + Sheet 抽屉；未读 / 全部 Tabs、骨架屏、空态、条目点击标记已读并按 link 跳转、全部已读、查看我的公告；60s 轮询对齐 React 口径）；已接入 `app-header.svelte` 搜索与全屏之间 |
| M2-7 | **架构图谱**：只读组织架构可视化（平移/缩放/Fit View/折叠展开），复用组织树接口；实现方式先选型（可自定义 SVG/Canvas 或评审后引入轻量库）；样式跟随主题语义 token | [x] | 2026-12-16 本地自检通过：选型 `@xyflow/svelte@2.1.0`（记录见 §7 / 指引 §6）；`org-chart*.svelte`（手写紧凑树布局 `org-chart-layout.ts`、平移 / 缩放 / Fit View / 折叠展开、自定义节点卡片、语义 token 适配暗色）；`org-chart-layout.test.ts` 6 用例通过 |
| M2-8 | **通讯录 Excel 导出**：`write-excel-file` 动态加载（或评审等价方案）、串行分页批量、`total` 超限拦截（上限 10000）、企业级样式（品牌色表头/斑马纹/状态高亮/冻结首行）、`EXPORT` 权限位门控与 loading | [x] | 2026-12-16 本地自检通过：`directory-export.ts`（动态 `import('write-excel-file/browser')` 4.1.1、串行分页、上限 10000 拦截、品牌色表头 / 斑马纹 / 状态高亮 / 冻结首行、`toFile`）；`directory-page.svelte` 按 EXPORT 位门控与 loading；导出内容 / 样式待浏览器手工核对 |
| M2-9 | **Dashboard 概览**：`GET /stats/overview` 取数；KPI 卡（数字滚动可用 `@number-flow/svelte` 或等价、sparkline、环比 badge）；登录趋势面积图 + 角色占比环形图（`@unovis/svelte`，口径对齐 Vue 端；主色分类色、Tooltip、7/30 日 Tabs 本地 slice、最近动态/公告、骨架/错误重试/入场动画/reduced-motion）；数据口径与契约 v1.12.0 一致 | [x] | 2026-12-16 本地自检通过：`features/dashboard/*`（单 query `staleTime 60s`；`kpi-card.svelte` NumberFlow 4.0.2 + 内联 sparkline + 语义 badge；`login-trend-chart.svelte` Unovis 面积图 + 双轴 + Crosshair/Tooltip；`role-distribution-chart.svelte` Unovis 环形图 + `oklch(from var(--primary) ...)` 分类色轮转 + 图例；`welcome-banner.svelte` 欢迎横幅；7/30 Tabs 本地截取；最近动态 / 最新公告 `viewAll` 按可见菜单过滤；骨架 / 错误重试 / stagger 入场 / reduced-motion）；`sparkline.ts` 纯逻辑 |
| M2-10 | **M2 门禁与文档回写**：全门禁 + CI；`feature-matrix.md` M2 9 行登记 🔧（累计 23 项已实现，上线后转 ✅）；progress/mechanisms/shared logic tests 更新 | [x] | 2026-12-16：本地七门禁全绿——`lint` 0 error、`check` 0 error 0 warning、`check-locales` 14 文件一致、`check:api-types` 无 diff、`test` 14 文件 / 76 用例、`build` 通过、`format:check` 通过；`svelte-autofixer` 覆盖 36 个改动 / 新增 `.svelte` 文件 issues 0；`feature-matrix.md` 9 行置 🔧、`progress.md` 置顶条目、`mechanisms.md` §62、`shadcn-svelte-guide.md` §6 / §8.3、`requirements.md` §7.3、`AGENTS.md` §19 已回写；CI 随分支推送确认 |

---

## 5. M3 — 偏好、多标签、列设置、命令面板、路由过渡（6 项任务）

**里程碑验收**：功能矩阵 Svelte 列累计 28 行 ✅；全门禁与 CI 绿；与 React 基准的偏好/多标签/列设置/命令面板/动画行为一致（保活如为近似方案则在文档与矩阵如实登记）。

| 编号 | 任务 | 状态 | 验收 / 证据 |
| --- | --- | --- | --- |
| M3-1 | **偏好设置抽屉**：九项全部落地（主题色含随机换色 + Black / 模式 / 色彩模式正常灰色彩弱 / 动画方向 / 路由动画 9 预设 / 速度 3 档 / 圆角 4 档 / 多标签显隐 / 重置）；落到 shadcn-svelte CSS 变量；持久化与首屏恢复；与路由动画/多标签/列设置联动 | [x] | 2026-12-16 本地自检通过（待阶段三统一验收上线）：`lib/themes/design-theme.ts`、`lib/stores/design-theme-store.svelte.ts`（8 项偏好 + 重置 + `runViewTransition` 揭示）、`lib/components/theme-settings-drawer.svelte`（主题色 11 色板 + 随机换色含极客黑、模式 3、色彩模式 3、方向 4、路由动画 9、速度 3、圆角 4、多标签开关、重置）、`app.css` 色板/圆角/色彩模式 CSS、`app.html` 色弱滤镜；`initDesignTheme` 在根布局启动恢复；`theme-mode-switcher` 改走该 store（后于 2026-12-16 验收修复中移除，登录页与顶栏统一用 `theme-settings-drawer` 对齐 React）；`lib/__tests__/design-theme.test.ts` 5 用例 |
| M3-2 | **多标签页与页面保活**：移植 `tabs-model` 及单测（32 用例口径参考 Vue/React）；tabs store（sessionStorage 持久化 + 标题快照/动态标题）；TagsBar（固定控制台、关闭热区/中键、右键菜单、横向滚动/拖拽/键盘可达视 React 口径）；保活按 M0 结论实现真实保活，或按计划登记已知差异并在 feature-matrix 标注；显隐开关接偏好 | [x] | 2026-12-16 本地自检通过：`lib/tabs-model.ts` + 39 用例（对齐 React 现行完整口径，含 `allowPrefixes`）、`lib/keepalive-pool.ts` + 16 用例；`lib/stores/tabs-store.svelte.ts`（`better-admin-tabs` sessionStorage + `refreshSeq`）；`lib/components/tags-bar.svelte`（固定 `/`、关闭/中键、右键菜单、拖拽排序、横向滚动、Shift+F10）；布局常驻登记/菜单清理/标题快照，语言切换与登出清缓存；`keep-alive-outlet.svelte` + `keep-alive-pane.svelte` 用 `mount()/unmount()` 实例池（keepAlive 菜单精确保活，上限 10，刷新重建）；公告详情动态标题 + parentTitle 写入 meta、面包屑两级兜底；2026-12-17 补齐标签栏键盘排序（空格 / 回车拾起、方向键移动、空格 / 回车放下、Esc 还原；不越过固定控制台标签） |
| M3-3 | **DataTable 列设置**：列可见性勾选 + 拖拽排序（`column-setting:{userId}:{routePath}` 持久化 key，与其它端互读格式一致）；10 个列表页接入；重置/回退动画按 React 基准；Popover/拖拽组件按 shadcn 组件规则实现 | [x] | 2026-12-16 本地自检通过：`data-table/column-setting.ts`（v2 `{hidden, order}` + 兼容 v1；9 用例）与 `data-table-view-options.svelte`（勾选至少保留 1 列、原生 HTML5 拖拽排序、重置 200ms FLIP、reduced-motion 跳过）；`data-table-toolbar.svelte` 扩展 `table`/`columnSettingKey`；9 页经工具栏 + 组织页详情卡操作区 + 字典页右栏接入，共 10 个列表页；全默认不落存储；排序偏移基线按挂载默认顺序（不复制 React 纯排序不落盘 quirk，记入 mechanisms §63）；2026-12-17 补齐键盘排序（把手带 `aria-label` 的 `Button`，空格 / 回车拾起、上下方向键移动、空格 / 回车放下、Esc 取消还原且不关闭 Popover） |
| M3-4 | **命令面板**：`Command` 组件实现；Ctrl+K 打开；菜单树按顶层分组（以 React 端 command-menu 口径为准；注意 Vue/Nuxt 钻取是有意差异，以 React 基准对齐）；中文/拼音前缀搜索（M0 验证）；快捷链接组；主题组（走 design-theme-store 切换，带揭示动画）；懒加载 chunk 与可访问名称对齐 GUI 冒烟 | [x] | 2026-12-16 本地自检通过：`features/command/command-model.ts`（按顶层分组拍平 + 祖先链 searchText + 菜单 i18nKey 拼音全拼/首字母 keywords）、`components/command-palette.svelte`（bits-ui `Command.Dialog`、`shouldFilter=false` 自过滤、快捷链接组、主题组走 `designTheme.setThemeMode` 揭示动画、`title/description/aria-label` 本地化）；`app-header.svelte` 搜索按钮改命令面板入口；`tests/e2e/smoke.spec.ts` 五端统一 Ctrl+K + 深色 option 硬断言 |
| M3-5 | **路由过渡动画**：用 SvelteKit `onNavigate` + `document.startViewTransition` 实现；复用 `themes/route-transitions.ts` 的 9 预设 / 3 档速度 / 方向反转 / `prefers-reduced-motion` 降级；偏好设置驱动；KeepAlive 刷新重播若适用；不引入第三方动画库 | [x] | 2026-12-16 本地自检通过：`lib/route-vt.ts`（`canRouteVt`/`startRouteVt` seq 门控/`applyRouteDirection` 菜单深度/`resetMainScroll`）、`app-root.svelte` `onNavigate` 仅 admin 布局内 pathname 变化播放并等待 `navigation.complete` + `tick()`；`app.css` 9 预设 keyframes + 变量 + `data-route-transition`/`data-route-vt`/`data-rt-speed`/`data-rt-direction` + reduced-motion；保活刷新按 `refreshSeq` 重建并重播动画；主题揭示 CSS 与路由 CSS 互斥 |
| M3-6 | **M3 门禁与文档回写**：全门禁 + CI；`feature-matrix.md` M3 5 行 ✅（累计 28/30）；progress/mechanisms 更新 | [x] | 2026-12-16：本地七门禁全绿（`lint` 0 error、`check` 0 error 0 warning、`check-locales` 14 文件一致、`check:api-types` 无 diff、`test` 18 文件 144 用例、`build` 通过、`format:check` 通过）；改动组件 `svelte-autofixer` 无 issues；功能矩阵 M3 5 行 + 回归测试行登记 🔧（待阶段三整体上线转 ✅，累计 28 项已实现）；progress/mechanisms §63/指引 §8.4/AGENTS/requirements 已回写 |

---

## 6. M4 — Playground（可选）、第二次上线与文档收尾（5 项任务）

**验收口径（2026-12-16 调整，2026-12-17 补收尾更新）**：阶段三（上）M0 + M1 与（下）M2–M4 合并交付，全部功能、贯穿测试与文档收尾完成后一次验收；30 项可适用功能（含 Playground 9 页演示 + 1 页不支持提示）验收通过；受影响端门禁与 CI 绿，用户验收并明确授权后一次合入 `main`。**上线后验收**：部署 `svelte.better-admin.cc` 并复跑线上只读冒烟；功能矩阵最终为 30/30（上线后 Playground 转 ✅ 并保留跳过备注），记录最终状态。上线配置与文档已在 M1 完成，M4 负责复核和补齐下半阶段的内容。

| 编号 | 任务 | 状态 | 验收 / 证据 |
| --- | --- | --- | --- |
| M4-1 | **Playground 演示场处理**：按用户 2026-12-17 确认方案 B 实现 10 路由——2026-12-17 先演示 8 页（新增 `motion@13.2.0`、`prismjs@1.30.0`、dev `@types/prismjs@1.26.6`），2026-12-18 接入 `theme-switch-animation@0.8.0` 的 Svelte 适配成为第 9 页；仅 `react-okr-tree` 无 Svelte 包保留菜单与路径并展示 Svelte 本地不支持提示（不改语言包 JSON）；补标签栏与列设置键盘排序；功能矩阵 Playground 行转 🔧，上线后转 ✅ 并保留 `react-okr-tree` 跳过备注 | [x] | 2026-12-17 完成：8 页演示 + 2 页提示页与 10 路由；新增 Playground 单测至 23 文件 163 用例；本地七门禁、svelte-autofixer（40 文件 issues 0）与 Playwright 冒烟通过（10 路由、列设置 / 标签栏键盘排序、中英切换、无 console / page error）。2026-12-18 完成 theme-switch-animation 0.8.0 适配接入：`check` 0 error 0 warning、改动文件 ESLint、`format:check`、`check-locales`、`test` 23 文件 163 用例、`svelte-autofixer`（新增 / 改动文件 `issues: []`）、`build` 与 Playwright 冒烟通过 |
| M4-2 | **下半阶段文档与全仓现状复核**：在 M1-12 的首发文档基础上补齐组织中心、Dashboard、偏好、多标签、列设置、命令面板与路由动画的说明；复核 README、文档站、AGENTS / requirements / GLOSSARY、功能矩阵、上线手册与组件指引；保留首批「四端」专名和历史记录，只更正已过时的当前功能 / 站点数量表述 | [x] | 2026-12-16：README 中英文、GLOSSARY、AGENTS §4/§17/§18/§19/§22、requirements 现状、docs/archive/plan-java-svelte.md、shadcn-svelte-guide 状态与文档站（content/index、progress/roadmap、progress/feature-matrix、frontends/svelte、lib/faq、landing/spec-sheet、landing/stacks、docs/diagrams）已同步为 M0–M4 已实现并完成文档与上线准备、29 项可适用功能待上线转 ✅（演示场 ⬜ 不计入分母）；验收修复后统一口径为「待 M4-4 合入 / 上线」；保留历史记录与专名不变；2026-12-17 再次同步补收尾口径（30 项含 Playground 9 页演示 + 1 页不支持提示） |
| M4-3 | **上线准备核对**：复核 M1 已就绪的 Render CORS、EdgeOne 项目 / 构建期 API 地址、DNSPod、`svelte-release`、`deploy-svelte.yml` 与 fallback 回退；确认下半阶段未引入新的平台配置依赖；线上冒烟补 M3 完整命令面板覆盖 | [x] | 2026-12-16 只读核对通过：`edgeone.json`（node 22.21.1 / pnpm 12.3.4 / build → `build` / rewrite `/* → /200.html`）、`.github/workflows/deploy-svelte.yml`（`apps/svelte/**` 触发 → force-push `svelte-release`）、`.env.example` 五个公开变量齐备；M3 未引入新的平台配置依赖；平台控制台操作仍须用户授权后执行；如有新增配置依赖则完成后再合入，无需重复建项目 / 分支 |
| M4-4 | **阶段三整体验收、合入与上线**：`apps/svelte` 全门禁 + CI `gate`、五个前端 GUI 冒烟全绿；功能矩阵 / 统计 / 文档核对通过；提交阶段三（M0–M4）整体验收清单，等待用户明确「合入」后 squash 合入 `main`；部署后复跑线上冒烟并回写 progress / 阶段完成状态 | [x] | 2026-12-18 用户验收通过、上线前门禁与生产构建产物复验通过；PR #40 squash 合入 `main`（`f6cebf21`）；首次上线 `svelte.better-admin.cc`，线上冒烟（`launch-runbook.md` §8.3）与五端 `e2e-prod-smoke`（5 passed）通过 |
| M4-5 | **阶段文档收尾**：上线验证通过后将主计划与本执行文档标为全阶段完成，再按 AGENTS §13 归档并同步引用；确认无过期临时验收文件遗留 | [x] | 2026-12-16 机制结论（§63）与指引（§8.4）已补齐；2026-12-18 上线验证通过后完成：主计划与本文档标为全阶段完成并移入 `docs/archive/`，引用同步，无过期临时验收文件遗留 |

---

## 7. 需要用户操作 / 确认的事项

| 项 | 时机 | 内容 | 状态 |
| --- | --- | --- | --- |
| Python/Pillow（本机图标脚本依赖） | 不晚于 M0-10 图标生成前 | 本机 Python 3.13.14 与 pip 可用，但未安装 Pillow；`build-assets.py` 需要 Pillow。请确认授权 `python -m pip install pillow`，或批准替代方案（用 Node + Chrome 等价实现图标生成，同时保持脚本为唯一入口） | ✅ 已解决：Pillow 13.0.0 已安装，M0-10 图标已生成 |
| Render `CORS_ORIGINS` | 阶段三全部完成并合入 `main` 前；M4 复核 | 保留线上 Nest 原有来源并追加 `https://svelte.better-admin.cc`（一旦设置即整体替换内置白名单）；环境变量变更后重启服务确认生效 | ❗ 待操作 |
| EdgeOne Makers 项目 | 阶段三全部完成并合入 `main` 前；M4 复核 | 新建项目：根目录 `apps/svelte`，生产环境关联 `svelte-release` 分支（预览自动部署关闭），环境变量配置构建期 `API_BASE_URL`（如 `https://api.better-admin.cc/api`，同时按需 `APP_NAME`/`APP_DESC` 等公开变量） | ❗ 待操作 |
| DNSPod CNAME | 阶段三全部完成后上线前；M4 复核 | 为 `svelte` 添加 CNAME 指向 EdgeOne 提供的接入值 | ❗ 待操作 |
| `svelte-release` 分支 | 阶段三最终部署前 | 初始化该分支后关联 EdgeOne；生产代码由 `deploy-svelte.yml` 在阶段三合入 `main` 后更新。后续阶段继续复用该分支，不能直接提交业务代码 | ❗ 待操作（配置在 M0-10 准备） |
| Playground 三依赖 | M4-1 | `react-okr-tree` 等仍无 Svelte 版；`theme-switch-animation@0.8.0` 已提供 Svelte 适配并接入；2026-12-17 用户确认方案 B：10 路由（9 页演示 + 1 页不支持提示），仅 `react-okr-tree` 保留提示页 | 已完成（2026-12-17；2026-12-18 更新） |
| M2 选型（公告富文本 / 架构图 / Excel 导出） | M2 开始前 | 优先框架无关/可评审实现（如 Tiptap 需确认 Svelte 集成、架构图自定义 SVG/Canvas 或评审库、`write-excel-file` 直接使用需确认浏览器 API）；选型结论记录评审 | ✅ 已定：Tiptap v3（`@tiptap/core` / `starter-kit` / `pm` 3.34.0）+ DOMPurify 3.5.0；架构图 `@xyflow/svelte@2.1.0`；导出 `write-excel-file@4.1.1`（浏览器动态 import）；Dashboard `@unovis/svelte` / `@unovis/ts` 1.8.1 + `@number-flow/svelte@0.4.2`；测试环境 `jsdom@30.0.1`；记录见 `requirements.md` §7.3 / 指引 §6 |
| 表单库/暗色切换器 | M0-3 | 候选 `sveltekit-superforms` / `mode-watcher`（版本已确认可用）；M0 实测定稿并登记 `requirements.md` §7.3 | ✅ 已定：Zod 4 + `Field`（不引 superforms）；`mode-watcher@1.1.0` |

---

## 8. 风险与应对（执行期持续更新）

| 风险 | 应对 |
| --- | --- |
| SvelteKit 3 很新，shadcn-svelte CLI / 文档可能未跟上（`#lib`、`vite.config.ts`） | M0-2 首先实测；CLI 不行走官方文档手工初始化/配置；结论回写 `shadcn-svelte-guide.md` §8 与 `mechanisms.md`；不通过常规 API 猜测（用 `@sveltejs/mcp` 查文档） |
| 页面保活（多标签）无 Svelte 原语 | M0-3 第 7 项先验证；可沿用池算法 + 重写渲染壳，不行登记已知差异并在 feature-matrix 标注 |
| M0 13 项中有不达标项（表单库/暗色/命令搜索/动画等） | 每项给出「可行/回退」结论；带备选方案报告，不阻塞其它任务；必要时登记差异 |
| 第三方 UI 库/组件诱惑 | 严格遵守 AGENTS §22 与指引 §2/§3：shadcn-svelte → 项目级自定义（注释原因）→ 第三方须评审记录；禁止替代 UI 库 |
| M2 富文本 / 架构图 / Excel 缺少现成 Svelte 绑定 | M2 前完成技术选型并记录（§7）；优先框架无关核心 + 项目级 Svelte 包装；避免引入第二个 UI 组件库 |
| Python/Pillow 未安装影响图标生成 | 按 §7 请用户确认安装 Pillow 或替代方案；脚本扩展任务仍必须在 M0-10 完成，生成物不得手工伪造 |
| 上线平台操作未完成导致合并后无法访问 | 阶段三最终合入前按 §7 逐项确认，M4-3 复核既有配置；保留 CORS 原有来源，核对构建期 API 地址与 fallback 产物；线上验证在部署后执行 |
| 与 main 漂移/长期分支 | 阶段三（上）+（下）共用同一分支 `feat/svelte-frontend` 连续交付；升级同步 main 并重跑门禁，均 squash 合入 |
| 全仓文档站点数量断言/现状表述漏改 | M1-12 完成首发文档 / website 测试 / 模板同步，M4-2 补齐下半阶段内容；核对「四端 / 五端 / 六端」是否为过时现状，保留历史记录与专名 |
| M1 冒烟误依赖 M3 命令面板 | M1-11 使用 M0 主题入口完成深色硬断言；四端现有断言保留，M3-4 再补 Svelte 的 Ctrl+K / 主题组断言 |
| 新增依赖评审缺失 | 每次引入前按 AGENTS §15 / §18.10 评审并记录理由/替代方案/跨端影响（写入 progress 或 mechanisms/requirements） |

---

## 9. 参考与移植映射（开工前先读）

- **规则/计划**：`AGENTS.md` §22（Svelte 硬性规则）、§18（全局开发规则）、§10（提交）、§15（依赖版本）、§17（部署）；`docs/archive/plan-java-svelte.md` §6（里程碑）/§7（横切）/§10（已定决策与待确认）；`docs/shadcn-svelte-guide.md`（运行形态、组件纪律、组件映射、13 项 M0 清单）；`docs/feature-matrix.md`（30 行功能与备注口径）；`docs/requirements.md` §4.7 / §7.3 / §12 / §15；`docs/launch-runbook.md`（上线）。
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
| 2026-12-15 | v0.2 | 更正原「M0–M4 全部完成后一次合入」安排：阶段三（上）M0 + M1 首次验收 / 合入 / 上线，线上验证通过后从新 main 开始阶段三（下）M2–M4，完成后第二次验收 / 合入 / 上线。新增阶段完成表；M1 追加首发文档与上线收尾两项，任务共 45 项；平台操作与首发文档前移至 M1，区分合入前与部署后检查，补 M1 主题冒烟的阶段依赖说明；Playground 沿用默认 ⬜。本次只修订文档，0 项开发任务完成 |
| 2026-12-15 | v0.3 | 文档漂移修正：§0.1 / §7 / §8 更新本机环境实测（Node v22.23.4 满足 kit >=22.17；Python 3.13.14 与 pip 可用但 Pillow 未装，Chrome / Edge 已确认存在）；M0-10 补充同步 Nest `.env.example` 本地端口注释（当前漏列 3100）、内置白名单补 Svelte 线上域名、`edgeone.json` 的 pnpm 版本钉 12.3.4；M1-12 补充 AGENTS §17 部署分工与 `svelte-release` 说明。仅改文档，Svelte 编码未开始 |
| 2026-12-15 | v0.4 | **M0 完成自检（11/11）**：脚手架 + SPA（fallback `200.html`）、shadcn-svelte 初始化（`#lib`）、api-client / auth-store / 守卫 / 错误页 / 异常页、i18next 响应式、mode-watcher 三态、`defineEnvVars`、布局骨架、CI 矩阵 32 组合、Dependabot、`edgeone.json`、`deploy-svelte.yml`、图标脚本扩展（Pillow 13.0.0）与 Nest CORS；13 项技术验证结论见指引 §8、`mechanisms.md` §59；六门禁全绿（lint / check / check-locales / check:api-types / test 17 / build）；功能矩阵 M0 5 行 🔧；下一步 M1 |
| 2026-12-15 | v0.5 | **M1-1～M1-12 完成实现与本地自检（12/13）**：认证 / 演示模式 / 我的账户（六卡 + 原生裁剪无新增依赖）/ DataTable + list query / 用户 / 角色 / 权限 / 菜单 / 字典 / 日志全部落地；Svelte GUI 冒烟接入 CI 并本地通过；首发文档与对外口径批量同步（README / 模板 / SECURITY / CONTRIBUTING / AGENTS / requirements / GLOSSARY / 文档站 5 演示站与 Svelte 页 / runbook §8）；`playwright.prod.config.ts` 与 `e2e-prod-smoke.yml` 加入 svelte；六门禁全绿（lint / check / check-locales / check:api-types / test 48 / build）；功能矩阵 14 行 🔧；M1-13 待用户验收授权、平台操作与首次上线 |
| 2026-12-16 | v0.6 | **阶段三（上）验收修复完成；交付口径改为一次验收 / 合入 / 上线**：按验收报告推送 M1 实现，修复 P1（外链菜单点击抛错、用户列表三列排序失效、错误页未登录直出）与对齐差异（七处弹窗禁用 ESC/遮罩关闭、头像裁剪边界钳制与滚轮/双指缩放、侧栏 GitHub 外链、强确认弹窗文案去重、任意 lucide 图标动态加载、用户表单选项按打开拉取、侧栏折叠浮层子菜单与 defaultOpen/多级菜单、嵌套 `<main>`、表格换行列宽、进度条 200ms 显示延迟、`/auth/me` 快照每次覆盖、Prettier 格式化 + ignore 拷入件与语言包）及小项（Close 文案本地化、排序字段范围校验、必填星号、侧栏开关 aria、全屏按钮、品牌区技术栈下拉、邮箱校验对齐、静态 id 去重）；Nest 内置 CORS 补 4175；文档修正 README / feature-matrix 进度与计数。口径：阶段三（上）+（下）在 `feat/svelte-frontend` 全部完成后一次验收、一次合入 `main`、一次部署上线，M1-13 并入统一次验收 / 上线；M2–M4 未开始、待用户指令 |
| 2026-12-16 | v0.7 | **阶段三（下）M4-2 / M4-3 收尾与第二阶段验收修复完成**：修复验收报告 P0/P1——`(app)/+layout.svelte` 多标签 effect 自循环（`untrack` 包裹 store 写入 + `syncMeta` 比较写回）、命令面板搜索与 `onSelect` 事件绑定（`onStateChange` + `onSelect`）、公告表单编辑回填串数据（移除 `keepPreviousData`、加 `isEdit`/id guard、清标题错误）、KeepAlive（`import.meta.glob` 过滤 `(app)`、注入 `$$_queryClient`、首帧同步池 / 刷新 key / 无 VT 回顶、实例 pathname 权限上下文）、公告详情抽屉名单缓存竞态、我的公告搜索/清空与 URL 同步、通讯录 `?deptId` 竞态、Dashboard 环图 Tooltip 解包与 CSS 特写度、主题属性改 `data-design-mode` 避开 Unovis 暗色选择器、深色主题 `--sidebar-primary-foreground`、组织排序校验 `sortFieldSchema`、图谱节点裁切、移动端搜索入口、标签栏滚轮与 ResizeObserver、登出清理 query/列表/标签状态等；新增 command-model 8 用例（19 文件 152 用例）。同步 `feature-matrix`（统计 0/29、计数口径）、`plan-java-svelte`、`requirements`、`launch-runbook`、`shadcn-svelte-guide`、`AGENTS`、README / GLOSSARY / 文档站为「M0–M4 实现与收尾完成，待 M4-4 合入 / 上线」 |
| 2026-12-18 | v0.9 | **Svelte Playground 接入 theme-switch-animation 0.8.0**：新增通用依赖 `theme-switch-animation@0.8.0`（精确锁版，`pnpm-workspace.yaml` 临时放行），使用 `theme-switch-animation/svelte` 适配将 `/playground/theme-switch-animation` 改为真实演示页（第 9 页演示，受控接入 `designTheme` store，options 稳定 getter 懒读，15 类动画 / 5 类 `reverse` 对齐 React / Vue）；`app.css` 增 `html[data-theme-demo-vt] [data-vt-name]` 摘名规则；Playground 口径改为 9 页演示 + 1 页不支持提示（仅 `react-okr-tree`）；状态、§0.1、§1、§6 M4-1 与依赖表同步；`check` / ESLint / `format:check` / `check-locales` / `test` 23 文件 163 用例 / `svelte-autofixer` / `build` 与 Playwright 冒烟通过；M4-4/M4-5 仍待用户授权 |
| 2026-12-17 | v0.8 | **Svelte 阶段三补收尾完成**：两处键盘排序对齐 React（标签栏 + DataTable 列设置；空格 / 回车拾起、方向键移动、空格 / 回车放下、Esc 取消还原且列设置 Popover 不关闭）；Playground 10 路由落地（8 页演示 + 2 页不支持提示，保留菜单与路径，不改语言包 JSON）；按方案 B 新增 `motion@13.2.0`、`prismjs@1.30.0`、dev `@types/prismjs@1.26.6`；功能矩阵 Playground 行 ⬜ → 🔧、30 项口径、单测 23 文件 163 用例；本地七门禁、svelte-autofixer（40 文件 issues 0）与 GUI / Playwright 冒烟通过；M4-4/M4-5 仍待用户授权 |
