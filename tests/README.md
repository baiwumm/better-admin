# better-admin tests（跨端测试资产）

跨技术栈的测试资产，不属于任何单一应用（扩栈计划 §10.2 第 14 项）。独立 pnpm 项目、自带 lockfile，不进根工作区；AGENTS §3 的目录树已登记本目录。

```text
tests/
├── contract/   # 框架无关契约测试（A2）：给定 base URL 黑盒验证任意实现与契约一致
└── e2e/        # Playwright 跨端 GUI 冒烟（A3）：登录 → 首屏 → 模块页 → 切深色 → 登出主干
```

## 为什么放这里

- 契约测试是 Java 后端（阶段二）的验收工具，也是今后改契约的回归网——它面向「任意实现」，不能挂在 Nest 或某个前端名下。
- GUI 冒烟面向五个前端（React / Vue / Next.js / Nuxt / Svelte），同样跨端。

## 运行方式

- 每个目标（Nest / Next / Nuxt）起**两个实例**：主实例关闭演示模式与限流跑主流程；守卫实例两者都开，跑只读守卫与 429 用例（演示模式与限流都是进程级开关，黑盒只能靠「怎么启动实例」控制）。
- 同一个 PostgreSQL 容器里每个目标一个数据库，互不干扰；夹具（受限角色、普通用户）一律走 API 创建，不直写数据库，唯一例外是演示池（种子级 SQL，API 无法构造演示角色）。
- CI 里由环境搭建脚本拉起 Nest、Next、Nuxt 与数据库（与 A3 共用），对应 `.github/workflows/ci.yml` 的 `contract` job（A2）与 `e2e-smoke` job（A3）。两个 job 失败时都会上传现场产物（服务日志 + 覆盖报告 / Playwright HTML 报告），产物名带 `run_id` 与 `run_attempt`，重跑不冲突。
- 线上演示站的只读冒烟：`.github/workflows/e2e-prod-smoke.yml`（**手动触发**，不默认开定时——对线上反复登录演示账号会产生会话与日志记录；计划 §10.2 第 16 项）。用例与 CI 同一份 `e2e/smoke.spec.ts`，仅 baseURL 换成五个演示站（Svelte 随阶段三合入上线后纳入）。**验证方式**：2026-12-13 本机用同一份线上配置（`playwright.prod.config.ts`）对原有四个演示站实跑，四端全绿；workflow 自身要等本文件合入默认分支后才能被 `workflow_dispatch` 触发（GitHub 只认默认分支上的 workflow 文件）。
- 本机无 PostgreSQL / Docker，契约测试一律靠 CI 迭代；GUI 冒烟可用线上配置在本机跑（`pnpm exec playwright test --config e2e/playwright.prod.config.ts`）。

## 当前状态

- 契约 **v1.14.10**（48 条路径 / 77 个操作）：`contract/` 断言套件——helpers（http / contract-schema（ajv 8 + OpenAPI 3.0 转换层）/ fixtures / coverage）+ 7 个 spec 文件 + 覆盖收尾（`zz-coverage`，未覆盖且无豁免即失败，报告写到 `coverage-report.json`）。
- CI `contract` job：TLS postgres 容器 → 每目标一库（Nest 迁移 + seed + 演示池种子）→ 三目标各起主/守卫两实例（共 6 个进程）→ 跑套件；`gate` 已接线。最近一次全绿：三目标 77/77 操作覆盖，149 个用例通过。
- A3（2026-12-13）：`e2e/` Playwright **1.66.0** 精确锁版，Chromium only，各前端一条冒烟：登录页可达 → demo-login 管理员 → 侧边栏核心菜单 → 用户 / 角色模块页表格 → 切深色 → 登出回登录页（Svelte 于 M1-11 接入、M3-4 补齐命令面板后五端统一走 Ctrl+K → 主题项「深色」）。定位全用角色 + 可访问名称，不新增 data-testid；**每一步都是硬断言，没有静默跳过的步骤**。
- 排序用例：`/users`、`/org/depts`、`/org/posts`、`/org/directory`、`/notices` 的 `sort` / `order` 断言「参数真的生效」——唯一列下 asc 与 desc 恰为逆序，非白名单值回落默认列（契约 v1.14.10 的说明口径）。
- 覆盖报告 `coverage-report.json` 是运行产物，**不入库**（`.gitignore` 已排除，CI 失败时随产物上传）。

## 明确不做的事

- 统计的 UTC+8 日界**不做黑盒断言**（CASE-PLAN §4 已登记）：黑盒无法控制时间，任何日界断言在零点附近都会偶发失败；日界口径由 Nest e2e 的白盒用例保证，契约套件只断言结构。
- Nest 独有的能力（API 日志落库、进程内定时清理、限流实现）不做跨端断言（豁免 X5 / X6 / X8）。
