# better-admin tests（跨端测试资产）

跨技术栈的测试资产，不属于任何单一应用（扩栈计划 §10.2 第 14 项）。独立 pnpm 项目、自带 lockfile，不进根工作区。

```text
tests/
├── contract/   # 框架无关契约测试（A2）：给定 base URL 黑盒验证任意实现与契约一致
└── e2e/        # Playwright 跨端 GUI 冒烟（A3）：登录 → 首屏 → 模块页 → 登出主干
```

## 为什么放这里

- 契约测试是 Java 后端（阶段二）的验收工具，也是今后改契约的回归网——它面向「任意实现」，不能挂在 Nest 或某个前端名下。
- GUI 冒烟面向四个前端，同样跨端。

## 运行方式（设计口径，A2 断言阶段落地）

- 每个目标（Nest / Next / Nuxt）起**两个实例**：主实例关闭演示模式与限流跑主流程；守卫实例两者都开，跑只读守卫与 429 用例（演示模式与限流都是进程级开关，黑盒只能靠「怎么启动实例」控制）。
- 同一个 PostgreSQL 容器里每个目标一个数据库，互不干扰；夹具（受限角色、普通用户）一律走 API 创建，不直写数据库。
- CI 里由环境搭建脚本拉起 Nest、Next、Nuxt 与数据库（与 A3 共用），对应 ci.yml 的 `contract` job（A2）与 `e2e-smoke` job（A3）。

## 当前状态

- 契约 v1.14.8（A2 补强已执行）：`contract/` 断言套件已落地——helpers（http / contract-schema(ajv 8 + 3.0 转换层) / fixtures / coverage）+ 7 个 spec 文件 + 覆盖收尾（`zz-coverage`，未覆盖且无豁免即失败，产出 coverage-report.json）。
- CI `contract` job：TLS postgres 容器 → 每目标一库（Nest 迁移 + seed + 演示池种子）→ 三目标各起主/守卫两实例（共 6 个进程）→ 跑套件；gate 已接线。
- 本机无 PostgreSQL / Docker，契约测试与 GUI 冒烟一律靠 CI 迭代（每次推送等 CI）。
- A3（2026-12-13）已落地：`e2e/` Playwright **1.66.0** 精确锁版，四端各一条冒烟（登录页可达 → demo-login 管理员 → 侧边栏核心菜单 → 用户/角色模块页表格 → 命令面板切深色 → 登出回登录页；定位全用可访问名称，无 data-testid）；CI `e2e-smoke` job（React / Vue 构建期指向本地 Nest，Next / Nuxt 自起服务端）+ `e2e-prod-smoke` 手动触发的线上只读冒烟 workflow。
