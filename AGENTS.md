# AGENTS.md — Better Admin 项目开发指南

> 指导 AI Agent 与开发者进行整个 Better Admin 项目的开发；业务开发前必读本文档与 [`docs/requirements.md`](docs/requirements.md)。
> 本文件只存**硬性规则 + 当前阶段指针**，细则一律「相对路径 + 章节号」指向真源文档，禁止复制规则内容（§13）。章节编号被全仓 110+ 处引用，**不得重排**；§18 有序列表条目只追加、不插入。

## 1. 项目简介

Better Admin 是用 **React、Vue、Next.js、Nuxt、Svelte、NestJS** 分别实现的全栈 Admin 系统，核心理念是**同一套产品、同一套 UI、同一套业务逻辑、同一套数据库，分别用不同技术栈完成实现**。定位与目标详见 [`docs/requirements.md`](docs/requirements.md) §1-§2。

## 2. 项目目标

- 所有版本共用**同一个 PostgreSQL 数据库**（Supabase 托管）。
- UI、业务逻辑、数据结构与 API Contract 跨技术栈**尽可能一致**（详见 requirements.md §2）。

## 3. 项目结构与多应用管理

**单仓库、多独立应用**：每个 `apps/*` 都能独立运行 / 构建 / 部署（如 `cd apps/react && pnpm dev`）。

```text
better-admin/
├── apps/       # react（UI 基准）· vue · next · nuxt（两个独立全栈）· svelte（纯前端 SPA）· nest（API）· java（平行后端，只交付代码）· website（文档站，Next.js 静态导出）
├── docs/       # 项目文档（§13）
├── assets/     # 跨端品牌资产真源 assets/logo/（ui-spec §19）
├── scripts/    # 仓库级脚本（sync-versions 等）
├── tests/      # 跨端测试资产（contract/ 契约测试 + e2e/ GUI 冒烟；独立 pnpm 项目自带 lockfile）
└── package.json  # 仅元数据；version 是全产品版本唯一真源（§15）
```

- **不引入 pnpm workspace**，各应用独立 lockfile——这是子目录独立部署的前提；`apps/` 分层仅是组织约定，不产生技术栈耦合。

## 4. 各技术栈职责

| 技术栈 | 核心约束 |
| --- | --- |
| **React** (`apps/react`) | UI Source of Truth；Hero UI 模板实现，不含 Shadcn UI（§7.2）；经 NestJS API 访问数据库 |
| **Vue** (`apps/vue`) | 还原 React 版页面 / 交互 / UX；Nuxt UI v4（§21）；经 NestJS API 访问数据库 |
| **Next.js** (`apps/next`) | 独立全栈，**不依赖 NestJS**；Hero UI 为主（§7.2） |
| **Nuxt** (`apps/nuxt`) | 独立全栈，**不依赖 NestJS**；Nuxt UI v4（§21） |
| **NestJS** (`apps/nest`) | 为 React / Vue / Svelte 提供 REST API；NestJS + Drizzle ORM + PostgreSQL |
| **Java** (`apps/java`) | 与 NestJS 平行的后端：实现同一 Contract，不单独定义接口；Spring Boot + jOOQ（表映射由代码生成，ADR 0007）；契约 / RBAC / 演示模式约束同 NestJS；**只交付代码、不部署、无线上地址**；阶段二 B0–B5 与验收补修已验收合入 `main`（2026-12-15），77/77 操作契约测试全绿 |
| **Svelte** (`apps/svelte`，M0 + M1 已实现并通过自检与验收修复，M2、M3 已实现并通过本地门禁与文档回写，M4 文档与上线准备已完成，待合入 `main` 与上线) | 纯前端，SvelteKit SPA 模式（关闭 SSR，不写服务端）；shadcn-svelte（§22）；默认经 NestJS API 访问数据（与 React / Vue 同列），线上域名 `svelte.better-admin.cc`；UI 基准与对齐口径同 Vue |

详细职责、目录结构与数据流见 requirements.md §4。

## 5. 数据库架构

- **统一 PostgreSQL**（Supabase 托管），仅作数据库平台；**不使用** Supabase Auth、RLS、Edge Functions。
- **Storage 唯一豁免**：用户头像可用 Supabase Storage（bucket `avatars`，public read）；上传由**服务端持密钥中转**，浏览器端不接触密钥；API 密钥用 `sb_secret_` 前缀、只走 `apikey` 请求头。
- **浏览器端禁止直接访问 PostgreSQL**，连接信息只存在于服务端环境变量。
- **TypeScript 技术栈 ORM 一律 Drizzle**，禁止仅因偏好更换；没有 Drizzle 实现的技术栈（Java 端：jOOQ，ADR 0007）数据访问层可用该生态的等价物，但表结构映射必须由生成器从迁移或数据库推导、不得手写。无论 ORM 是否一致，PostgreSQL Schema / 数据模型 / 业务规则 / 数据类型 / API Contract **五项一致**，Schema 真源与迁移只在 NestJS 端。TypeScript 服务端数据库代码动手前先查 `.agents/skills/drizzle-orm`（§18 第 7 条）。

## 6. API 架构

- React / Vue / Svelte 消费 **NestJS** REST API；Next.js / Nuxt 各自实现 Server API；Java 后端是 NestJS 的平行实现，实现同一 Contract（ADR 0006）。
- **OpenAPI 是 API Contract 唯一事实来源**（`apps/nest/openapi/openapi.yaml`）：**先定义 Contract，再实现**；所有技术栈遵循同一 Contract，不得为实现方便自行修改。
- 修改 Contract 必须先评估 **React、Vue、Next.js、Nuxt、NestJS 五端影响**（Svelte 端、Java 端一并纳入）；契约 / Schema 变更先更新 openapi.yaml 与 `apps/nest/docs/database-design.md`，再动实现。

## 7. UI 一致性要求

- **7.1 设计基准**：**React 是 UI Source of Truth**（页面结构、交互、Design Tokens、组件行为、Loading / Empty / Error State、Responsive、Dark Mode）；React 未实现的页面，其他栈**不得自行创造 UI 方案**，保持设计语言与基准一致。
- **7.2 UI 组件库策略**：React / Next.js = **Hero UI + 项目级自定义组件**两级（Shadcn UI 层级已于 2026-09-22 作废）；Vue / Nuxt = **Nuxt UI v4 唯一组件库**。细则单源 [`docs/ui-spec.md`](docs/ui-spec.md) §18.3，Vue / Nuxt 细则见 §21 与 [`docs/nuxt-ui-guide.md`](docs/nuxt-ui-guide.md)；Svelte = **shadcn-svelte**，见 §22。⚠️ **浮层开合状态必须用 Hero UI 的 `useOverlayState()`**（`isOpen` / `onOpenChange` 挂最外层 Overlay 组件，`state.open()` / `close()` / `toggle()` 触发），**禁止裸 `useState` 布尔量控制浮层**——否则 react-aria 受控流不匹配、弹窗不显示（编码级规则，单点维护在本条）。HeroUI 组件任务**先查文档再动手**：`.heroui-docs/react` 索引可能滞后于依赖版本，新组件以官方站 + `node_modules` 内 `.d.ts` / 源码取证为准。
- **7.3 Design Tokens**：React / Next.js 以 Hero UI 设计体系为主要参考形成**一套项目级 Design Tokens**，全站共用这一套；主色 / Background / Border / Focus / Radius / Typography / Spacing / Shadow / Dark Mode 全覆盖，项目级自定义组件复用同一视觉体系（细则 ui-spec §18.3）。
- **7.4 跨端一致**：页面、UI 组件、视觉（色彩 / 字体 / 间距 / 圆角 / 阴影 / 图标风格）四端保持一致，组件清单见 requirements.md §7.2。

## 8. 认证与权限要求

- **不使用 Supabase Auth**，认证体系由应用自身实现；各前端实现行为保持一致（登录 / 登出 / Session / 用户身份 / 路由权限 / API 权限）。
- 权限模型 **RBAC**：用户 ↔ 角色 ↔ 权限（位掩码），支持菜单与权限关联控制；**服务端必须校验 API 权限**，不能只依赖前端路由守卫。

## 9. 环境变量管理规范

- **单一真源是 Infisical 项目 `better-admin`（环境 `prod`）**：本机不保留 `.env` / `.env.local`；各子项目仍提交 `.env.example` 作键名模板（不含真实值），**真实密钥（数据库连接串、JWT 密钥、OAuth Secret）严禁入库**，`.infisical.yaml` 亦不入库。
- 需要密钥的是 `apps/nest`、`apps/next`、`apps/nuxt`、`apps/java`：前三个各自带 `secrets:check` / `dev:secrets`（nest 为 `start:dev:secrets`）/ `build:secrets`；`apps/java` 无 pnpm 包装脚本，`.env.example` 为键名模板，自检用 `infisical run --env prod --path /shared --path /java -- node ../../scripts/check-env.mjs java`（在 `apps/java` 目录）。`apps/react`、`apps/vue`、`apps/svelte`、`apps/website` 只有公开配置，照旧用各自 `.env.example` 的默认值。`db:*` 等一次性脚本无专属包装，用 `infisical run --env prod --path /shared --path /nest -- pnpm db:migrate` 直接注入。
- 密钥按文件夹组织：`/shared` 放跨应用共用的 `JWT_*`、`REFRESH_EXPIRES_*`、`SUPABASE_URL`、`SUPABASE_SECRET_KEY`，`/nest`、`/next`、`/nuxt`、`/java` 各自独有的键（含各自的 `DATABASE_URL`）；注入时以 `--path /shared --path /<app>` 叠加。⚠️ **`DATABASE_URL` 的端口差异是刻意的**：nest 用 `6543`（Supavisor 事务模式，请求结束即归还连接），next / nuxt / java 用 `5432`（next / nuxt 会话模式 prepared statements 需要；java 的 JDBC 默认用预编译语句；java 的键是 `jdbc:postgresql://...` 形式并自带 `sslmode=require`）；四份指向同一个 Supabase 库，**不要「统一」成同一端口**。
- `JWT_REFRESH_SECRET` 刻意留空且不入库：代码把空串归一为「未设置」并回退 `JWT_SECRET`（`apps/nest/src/config/env.ts`、`apps/next/src/lib/server/auth/tokens.ts`、`apps/java/src/main/java/cc/betteradmin/config/EnvConfig.java`）。
- 数据库连接信息只在**服务端**环境变量；前端可见变量必须显式带公开前缀（`VITE_*` / `NEXT_PUBLIC_*` / `NUXT_PUBLIC_*`）；命名用大写下划线（`DATABASE_URL`、`JWT_SECRET`）。**Svelte 例外（plan §10 第 18 项已确认）**：`apps/svelte` 的公开变量不带前缀（`API_BASE_URL`、`APP_NAME`、`APP_DESC`、`DOCS_URL`、`BLOG_URL`），由 `src/env.ts` 的 `defineEnvVars` 以 `public: true` / `static: true` 声明（SvelteKit 3 无前缀机制），业务从 `$app/env/public` 经 `#lib/env.js` 读取。
- 新机器三步：`infisical login` → 仓库根 `infisical init --project-id 1d484d6a-66a1-405b-a198-1abf3f6960b8` → 进子应用目录跑 `pnpm secrets:check` 自检。
- 删除 vault 里的键必须带 `--type shared`：`set` / `create` 写的是 shared 密钥，而 `delete` 默认 `--type personal`，漏参数会报 `Secret not found` 而键其实还在、注入照旧有值。改完 vault 后**已启动的进程不会热更**（环境变量是启动快照），要重启才拿到新值。
- `apps/nest` 的 `pnpm test` 只有 e2e（`test/**/*.e2e-spec.ts`），需要可执行 DDL 的直连串 `DATABASE_TEST_URL`（5432，勿用 6543 pooler）；该键**不在 vault**（会真写库），跑 e2e 时自行提供。

## 10. Git 提交规范

- **Conventional Commits**：`feat / fix / docs / style / refactor / perf / test / chore / build / ci`；描述用中文，格式 `<type>: <简短描述>`（如 `feat: 用户管理新增分页功能`）。
- 提交前保持代码可构建、测试通过；**单次提交单一目的**。
- **AI 参与提交必须带 trailer**：正文后空一行，追加连续的 trailer 块；具体写法（`Co-authored-by` 只写产品名与 registry 邮箱，模型名不得写进姓名；模型名只进 `Assisted-by` 的 `host:model`）、身份表与校验流程一律以 `ai-commit-trailer` skill 为唯一规范，本文不重复其定义；`Co-authored-by` 的身份按**实际运行本次会话的产品**从 `references/agents.json` 匹配（Codebuff / Trae 等各有自己的 registry 邮箱），不得照抄其它产品的身份；人工独立完成的提交不加 AI trailer。

- **提交前自检**：用 `ai-commit-trailer` Skill 的 `normalize.mjs check --message <文件>` 校验，exit 0 才算通过（`fix --write` 可自动归位 trailer）。
- **历史不可随意重写**：已推送的提交不回改；重写未推送历史必须由用户明确要求，并先建备份分支。

## 11. 代码规范

统一 **Prettier** 格式化（遵循各子项目既定配置）+ **ESLint** 静态检查（提交前 0 error）。

## 12. TypeScript 规范

- 全项目 **TypeScript 严格模式**，类型显式标注到接口边界（公共函数签名、业务数据结构、API 请求 / 响应）。
- 业务数据类型（用户 / 角色 / 权限 / 菜单）定义清晰 interface 并跨栈一致；API 请求 / 响应类型与 API Contract 对齐；共享结构尽量从 OpenAPI 单源派生。

## 13. 文件组织规范与文档体系

- 各子项目遵循框架约定目录结构（Next App Router、Nuxt、NestJS 模块化等）；业务模块按领域组织（用户 / 角色 / 权限 / 菜单 / 设置 / 日志），保持跨栈结构对应。
- **文档体系（单一职责，规则只在一处维护）**：

| 文档 | 职责 |
| --- | --- |
| `AGENTS.md` | 硬性规则 + 当前阶段指针；不存放进度细节 |
| `GLOSSARY.md` | 领域术语表（现状导向）：只定义本项目专有概念与统一叫法，不写实现细节与历史 |
| `docs/adr/` | 架构决策记录：只收「难逆转 + 反直觉 + 真实取舍」的决策，一页一段 |
| `docs/progress.md` | 阶段进度（新条目**置顶**倒序）；查「某模块何时 / 为何做成现在这样」进这里；只记「做了什么 / 关键决策 / 已知限制」 |
| `docs/mechanisms.md` | 机制沉淀（代码行为的技术结论，代码为准）；遇反直觉框架 / 库行为、排查「为何这样实现」先查这里 |
| `docs/requirements.md` | 业务需求真源 |
| `docs/ui-spec.md` | UI 规范真源（本文件 §7 只留策略级） |
| `docs/feature-matrix.md` | **前端实现功能对齐状态唯一追踪源**（✅/🔧/❌/⬜）；查某功能某端做没做进这里（里程碑代号定义在其头部） |
| `docs/react.md` / `docs/routing.md` | React 版本 / 路由说明（不维护完成状态） |
| `docs/react-performance.md` | Vercel React Skills 项目适用政策（§20 指向） |
| `docs/nuxt-ui-guide.md` | Nuxt UI 组件使用指引（§21 指向） |
| `docs/shadcn-svelte-guide.md` | Svelte 端 shadcn-svelte 组件使用指引（§22 指向） |
| `docs/plan-java-svelte.md` | 扩栈开发计划（契约基建 + Java 后端 + Svelte 前端）：阶段、验收与待确认事项；执行完成后归档 |
| `docs/svelte-dev-plan.md` | Svelte 分阶段任务清单与验证证据；阶段安排遵循扩栈主计划，功能完成状态仍以 feature-matrix 为准；执行完成后归档 |
| `docs/launch-runbook.md` | 上线操作手册：部署顺序、环境变量、冒烟与回滚（版本更新复用） |
| `docs/launch-audit.md` / `docs/code-review-backlog.md` | 上线审计台账（已归档只读）/ 代码审查未修项追踪 |
| `docs/archive/` | 已归档的一次性报告与修复台账（只读追溯，保留原文件名；剩余决策项由 `code-review-backlog.md` 承接） |
| `apps/nest/docs/*` | 数据库设计、OpenAPI Contract 设计说明 |

- **目录约定**：`docs/` 根目录只放活文档；一次性报告、已收尾审计台账等移入 `docs/archive/`，保留原文件名以避免断链。归档文档只读，不再更新；残余待办迁移到 `code-review-backlog.md`。
- **更新触发**：完成阶段 → progress.md 置顶条目 + §19 同步；契约 / Schema 变更 → openapi.yaml / database-design.md 先行；机制结论 → mechanisms.md（进度条目只留一行引用）；新增功能 → feature-matrix.md（§18 第 5 条）；新增或改写领域术语 → GLOSSARY.md；出现「难逆转 + 反直觉 + 真实取舍」的决策 → `docs/adr/`（按序编号）。
- **现状与历史分离**：「当前是什么」的表述过时必须更新；「当时做了什么」的记录（progress 条目、变更记录表、README 阶段历史）**永不回改**，事实修正写新条目。

## 14. 命名规范

目录 / 文件 kebab-case；组件 PascalCase（与文件名一致）；函数 / 变量 / 字段 camelCase；常量 UPPER_SNAKE_CASE；路由 / URL kebab-case；API 契约字段 camelCase 跨端一致，避免命名漂移。

## 15. 依赖与版本管理

- 包管理器统一 **pnpm**，依赖锁版本（lockfile），各子项目依赖相互独立；安装新依赖前按 §18 第 10 条评审。
- **版本按产品级统一**：根 `package.json` 的 `version` 是唯一真源，各子项目 version 同 release 内保持一致。发布流程：改根 version → `pnpm sync-versions`（未变化文件不重写）→ 单提交 `chore: release vX.Y.Z`（先合入 main）→ `git tag vX.Y.Z && git push origin vX.Y.Z` → CI `.github/workflows/release.yml` 自动创建 GitHub Release（tag 校验根 version 一致 + 必须落在 main 上；本仓不发 npm 包）。

## 16. 测试与常用命令

- 关键业务逻辑与 API 要有自动化测试（重点：用户 / 角色 / 权限）；前端重组件与关键交互，后端重 API 与业务逻辑；数据库测试用隔离库（nest e2e 走共享库 e2e schema，坑见 mechanisms §42）。
- 各端命令以**环境真源为准**：dev / build / lint / test / type-check（或 typecheck）等 scripts 一律查各端 `package.json`（勿在本文件维护副本）；语言包完整性：react / next / nuxt / svelte 跑 `check-locales`，vue / nuxt 由 `sync-locales` 在 dev / build / test 前自动同步，svelte 另配 `check:api-types`（契约类型防漂移）；CI `ci.yml` 矩阵（Next / Nuxt / Svelte）把关。
- **Java 端**（`apps/java`，Maven 项目、无 package.json）：构建与不连库单测 `./mvnw verify`（需 JDK 25，见 `apps/java/README.md`）；连库的契约验证只在 CI `java` job 跑 `tests/contract` 全量套件（`CONTRACT_TARGETS=[java]`，含 77 操作覆盖报告）。
- **测试 Skill 版本约束**：`vitest` skill 最新版基于 Vitest 5 beta，本项目实际使用 Vitest 4；新增 API 与配置不得直接照搬，以项目安装版本、`node_modules` 类型定义和官方文档为准。

## 17. 部署规范

- **平台分工速览**：React / Vue / Svelte / website → 腾讯云 EdgeOne Makers（React / Vue / Svelte 为纯静态 SPA，website 为静态导出文档站）；Next / Nuxt → Vercel；NestJS → Render；数据库 → Supabase PostgreSQL。项目域名统一为 `better-admin.cc`（`www.` 文档站、`react.` / `vue.` / `next.` / `nuxt.` 四端、`api.` 为 NestJS；`svelte.` 为 Svelte 端，随阶段三（M0–M4）全部完成后一次合入首次上线，当前待上线），zone 托管在腾讯云 DNSPod。**Java 端只交付代码、不部署、无线上地址**。**各端域名、环境变量、部署顺序与回滚以 [`docs/launch-runbook.md`](docs/launch-runbook.md) 为唯一真源**；六端已于 2026-09-23 上线，线上即演示环境（Nest / Next / Nuxt `DEMO_MODE=true`）。
- **部署按目录触发**（各平台机制不同）：React / Vue / Svelte / website 由 `.github/workflows/deploy-<app>.yml` 在对应 `apps/<app>/**` 变化时把 main 强推到各自的 release 分支（`react-release` / `vue-release` / `svelte-release` / `website-release`），EdgeOne 生产环境只跟随该分支（其自动部署关不掉）——**看到这些分支不要删，也不要直接往里提交**；Next / Nuxt 靠各端 `vercel.json` 的 `ignoreCommand`（`git diff --quiet HEAD^ HEAD -- .`；仓库只允许 squash 合入，故 `HEAD^` 即上一个 main）；NestJS 靠 Render 的 Root Directory（`apps/nest`，目录外变更不触发自动部署）。
- React / Vue / Svelte 的 SPA 深链回退由各端 `edgeone.json` 的 `rewrites` 提供（React / Vue 为 `/* → /index.html`，Svelte 为 `/* → /200.html`；EdgeOne 先匹配静态资源、未命中才回退；**缺它刷新任意深链即 404**——2026-11-02 由 CF Workers 迁 Vercel 时就栽在这里）。文档站裸域 `better-admin.cc` → `www` 的 301 由 `apps/website/edgeone.json` 的 `redirects` 提供。EdgeOne 的 `rewrites` 不支持外部 URL：React / Vue / Svelte 调用 API 走浏览器直连 + Nest CORS 白名单，不做同源代理。
- **Next / Nuxt 必须留 Vercel**：数据层是 postgres.js TCP 直连，Workers 运行时跑不了；EdgeOne 在本项目只承载纯静态端。
- ⚠️ **Nest Render 保活（勿动）**：UptimeRobot **HTTP(S) 类型**每 5-10 分钟探活无鉴权 `GET /api/health`（无 DB 访问）；**禁止 PING（ICMP）类型**——它不发 HTTP 请求，只会永远 Down 而服务其实健康（机理与验证口径 mechanisms §39）。

## 18. AI Agent 开发规则（硬性）

1. **不允许为了方便而修改既定的项目架构**（架构约束见本文档与 requirements.md）。
2. **不要为了实现某一个版本而破坏其他版本的设计一致性**。
3. **React / Next.js 代码生成与重构必须遵循 Vercel 官方 React Skills 三件套**（性能 / 组合模式 / View Transitions，详见 §20）；与本文档架构约束、UI 组件库策略（§7.2）冲突时以后者更高优先级，但性能模式不得无故违反。
4. **全局语言规则（跨会话持久生效）**：全部对话、思考与回复一律**中文**；代码注释、文档、提交信息也以中文为主，仅代码标识符、命令、API 字段等必须英文的场合保留英文。
5. **功能矩阵同步（跨会话持久生效）**：新增功能、完成迁移或功能状态变化时**必须同步 `docs/feature-matrix.md`**，并在提交信息中体现；该文件是前端对齐状态唯一追踪源。
6. **Skill 安装位置统一（跨会话持久生效）**：项目级 Skill 一律装到 `.agents/skills/<skill-name>/`，装入前先 `ls .agents/skills/` 查重（现有清单以目录为准，勿在本文件维护副本）；禁止 `.claude/skills/`、`agent/` 等重复位置，skills CLI 若自动生成 `.claude/` 符号链接应删除。
7. **Server 端数据库代码必须参考 `drizzle-orm` Skill**（schema / 查询 / 事务 / 迁移 / relations，重点吸收其反模式清单）。该 Skill 为社区维护（非官方），与项目实际行为冲突时**以项目既有代码与 drizzle-orm 0.45 实际行为为准**。非 TypeScript 技术栈（Java 端）的数据访问层按 §5 的例外条款执行。
8. **Nuxt 开发必须遵循官方完整指南（跨会话持久生效）**：一切 Nuxt 开发先查证 https://nuxt.com/llms-full.txt ，**禁止凭记忆使用 Nuxt API**；能力有官方 Module 或框架内置机制时优先采用；与本文档冲突时以本文档为高优先级。
9. **需求优先级**：用户当前明确需求 > `docs/requirements.md` > `AGENTS.md` > 项目现有代码与架构 > 框架官方最佳实践。需求与既有规则冲突时：**不静默修改架构、不自行选方案**，明确指出冲突、给出可选方案、**等确认后再动架构**。
10. **不擅自引入依赖**：新依赖先评估是否真的需要 / 有无现有替代 / 维护成本 / 对跨栈一致性的影响；有简单原生实现或既有能力时优先用现有能力。
11. **不擅自修改架构**：数据库 Schema、API Contract、目录结构、ORM、认证方案、UI 基础方案、状态管理、请求库均不得因任务方便而更换；确需修改先说明原因与影响。
12. **阶段性开发**：**一次只改当前阶段涉及的技术栈**，新想法只登记不动手（Phase 1-8 已完成，Phase 9（Svelte）进行中：阶段三（上）M0 + M1 已实现并通过自检与验收修复（2026-12-16），阶段三（下）M2、M3 已完成实现并通过本地门禁与文档回写（2026-12-16），M4 文档收尾与上线配置核对完成（2026-12-16），同分支 `feat/svelte-frontend` 待一次合入 `main` 与一次部署上线；阶段状态见 §19，定义见 requirements.md §15）。阶段完成的门槛全部可观测：受影响端 `build` 通过、类型检查 0 error、改动文件 eslint 0 error、测试全绿；随后总结修改、明确阶段状态、等待用户安排下一阶段。
13. **跨技术栈一致性检查**：改 Schema、Contract、核心模型或业务规则时必须评估 **NestJS、React、Vue、Next.js、Nuxt 五端与数据库 / OpenAPI 真源**的影响——**评估 ≠ 立即全改**：单栈阶段只改当前栈，待同步项**登记到 progress.md 当前条目**（写明涉及端与文件），完成同步后销项。
14. **UI 基准**：React 不仅是视觉参考，也是布局、组件行为、响应式、Dark Mode 与三态（Loading / Empty / Error）的参考基准；对齐口径见 §7。

## 19. 当前阶段状态

> 进度细节一律查 [`docs/progress.md`](docs/progress.md)（倒序）与 feature-matrix；本节只留快照与「勿遗忘」约束。

- **当前阶段**：六端统一上线已完成（2026-09-23）后进入持续迭代，最新版本 **v1.2.4**（tag 见 release.yml 流程）。近期里程碑：**域名迁移收官**——六端换域 better-admin.cc + React / Vue 迁 EdgeOne Makers（2026-12-13；执行手册归档 `docs/archive/domain-migration.md`，EdgeOne 行为结论 mechanisms §53）；全库代码审计 88 项修复与 H-7 / I-6 第一阶段测试基建、Dependabot 新增 23 条告警聚合修复、剩余 11 条告警修复至 open 归零、Vue / React Agent Skills 整理更新、Vue / Nuxt Skill 规范审计修复、审计剩余决策项处置（2026-12-04 ～ 2026-12-05；审计文档已归档，状态与风险处置见 `docs/code-review-backlog.md`）。
- **当前待办**：审计可处理项已清零，暂缓 / 接受风险项见 [`docs/code-review-backlog.md`](docs/code-review-backlog.md)。**扩栈阶段一、二均已验收并合入 `main`**（契约基建 `b1687468`，2026-12-13；Java `cf709793`，2026-12-15，Java 只交付代码、不部署）。**阶段三（Svelte）按 2026-12-16 用户明确口径改为一次交付：阶段三（上，M0 + M1）已完成实现、本地自检与验收报告问题修复**（六门禁全绿、Svelte GUI 冒烟通过、首发文档与部署配置就绪；M1-13 改为随阶段三统一验收、首次合入与上线）；**阶段三（下）M2（组织中心 8 项 + 公告 / 站内信 / Dashboard）与 M3（偏好设置 / 多标签保活 / 列设置 / 命令面板 / 路由过渡）于 2026-12-16 完成实现、本地七门禁与文档回写（M2 10/10、M3 6/6，功能矩阵累计 29 行 🔧 已实现待上线）；M4-1 演示场标 ⬜、M4-2 下半阶段文档与全仓现状复核、M4-3 上线配置只读核对已完成（2026-12-16）**；尚余 M4-4 合入 / 上线与 M4-5 上线后归档，在同一分支 `feat/svelte-frontend`，只待一次合入 `main`、一次部署上线（取代此前两次验收 / 合入 / 上线安排）。分支与阶段完成情况见 [`docs/plan-java-svelte.md`](docs/plan-java-svelte.md) §3.1 / §3.2；任务与验证证据见 [`docs/svelte-dev-plan.md`](docs/svelte-dev-plan.md)。
- 📌 **备忘（非待办）**：CI `nest-e2e` 走自托管 TLS postgres 容器，不连 Supabase（直连 / pooler 均不可用作 CI 测试库，原因见 mechanisms §42）；初版方案曾设计 `TEST_DATABASE_URL` secret，改判容器方案后从未实际创建。
- ⚠️ **website 内容是手写 MDX、不是 `docs/` 的自动同步**（`apps/website/content/**` 独立维护）——`docs/` 每次口径变化必须人工回写文档站（曾因此积压过时数字，launch-audit #11 / #12）。
- **品牌标识**：已定稿方案 03「Monogram B」精修版，真源 `assets/logo/`；除 Next 外五端的 `public/` 图标 + Next 端 `src/app/` 文件约定图标均由 `build-assets.py` 统一生成，**新增端或图标路径必须同步扩展脚本**；几何常量与验收口径 ui-spec §19。⚠️ Next 的 file-based metadata 优先于 `metadata.icons`。
- **super_admin 保护设计（勿推翻）**：超管「全量权限」是 seed 写入 role_menus 的 `-1n` 全量位经登录 / 每请求实时 OR 聚合而来（`auth.service.aggregatePermissions`），**不是代码身份判定**；清空授权 = 全后台立即 403 且无自助恢复，故 `PUT /roles/{id}/menus` 与 `DELETE /roles/{id}` 对 `code === 'super_admin'` 必须返回 403 `SUPER_ADMIN_ROLE_PROTECTED`（背景见 progress.md 当时的契约 v1.4.2 / v1.4.3 条目——契约版本独立于产品版本编号，现行 v1.14.10）。
- **Playground 演示场**：10 页四端全部对齐（明细见 feature-matrix）；引入会自行输出 className 的第三方渲染器前，先查与 HeroUI 全局 BEM 类撞名（mechanisms §27，曾发生 prism `.tag` 撞 HeroUI Tag）。
- **TanStack 官方 Skills（暂缓安装，勿遗忘）**：官方 SKILL.md 内嵌于 npm 包，项目已装版本尚不含；待四端下次例行升级 TanStack 全家桶（react / next 端的 react-query / react-table / react-router，vue / nuxt 端的 vue-query / vue-table）时随包带入并在 §20 登记，**不要为获取 Skill 单独发起依赖升级**（§15 锁版本约定）。
- **站点探活验收口径**：Next 未登录访问受保护路由返回 **307 → `/sign-in` 属产品预期路由守卫**（用户 2026-11-04 确认），探活时 307 跳转后落到 200 即视为通过，不要按「首页必须 200」判失败。

## 20. React / Next.js 全局规范（Vercel Skills）

- React / Next.js 一切代码生成与重构必须遵循三件套：`vercel-react-best-practices`（性能与正确性）、`vercel-composition-patterns`（组合模式与组件 API，含 React 19 变更）、`vercel-react-view-transitions`（动画过渡，扩展动画不引入第三方库），均装于 `.agents/skills/`。
- 触发范围、冲突裁决与适用范围限定详见 [`docs/react-performance.md`](docs/react-performance.md)；与本文档架构约束冲突时以本文档为高优先级；Vue / Nuxt 不适用本节（见 §21）。
- **Next.js 框架 API / 行为以包内内置官方文档为准**：`apps/next/node_modules/next/dist/docs/`（版本与依赖精确匹配，随 install 到位）——先查文档再写 Next API，不凭训练记忆；升级 Next 16.3+ 后 `next dev` 自动生成的 agent 规则文件须人工核对不覆盖本文档。

## 21. Vue / Nuxt 全局组件规范（Nuxt UI）

> 本节为 Vue / Nuxt 范围内的更高优先级规则，与 §7.2 相关表述冲突时以本节为准；操作细则见 [`docs/nuxt-ui-guide.md`](docs/nuxt-ui-guide.md)。

- **组件库唯一**：Vue 与 Nuxt 统一 **Nuxt UI v4**（`@nuxt/ui`）；**禁止引入** Vuetify、Quasar、Element Plus、PrimeVue、shadcn-vue 等替代库。
- **组件优先级（硬性）**：Nuxt UI 内置 → 项目级自定义组件（基于 Nuxt UI 原子组件拼装，注释说明原因）→ 第三方 Vue 组件库（必须先评审：记录理由 + 替代方案，批准后引入）。
- **布局硬约束**：侧边栏 / 顶部栏 / 命令面板必须优先官方 Dashboard 套件（`UDashboardGroup` / `UDashboardPanel` / `UDashboardSidebar` / `UDashboardNavbar` / `UDashboardSearch` / `UCommandPalette` 等），禁止从零手写。
- **图表库不属于「UI 组件库唯一」约束**：Vue 端 = **Unovis**（`@unovis/vue` + `@unovis/ts` 精确锁版），Nuxt 端 = **nuxt-charts**；不强求同源引擎，只对齐功能与信息口径（选型实测 mechanisms §32）。
- **主题策略**：直接用 Nuxt UI 默认 Design Tokens 与 Color System，暗色由内置 color mode 提供；不从 React 端移植 token、不建映射层；品牌定制经 `ui({ ui: { colors } })`，禁止业务代码硬编码色值。
- **代码生成前置检查**：产出前 ① 确认 Skill 可用（`npx skills ls` 应列出 `vuejs-ai/skills`、`antfu/skills`、`vueuse/skills` 与 `nuxt/ui` 相关技能，均装于项目级 `.agents/skills/`）；② 查 Nuxt UI 官方文档确认组件存在、API 正确，**禁止凭记忆或猜测使用 Nuxt UI API**。
- **Vue Skill 触发与版本约束**：修改 Vue SFC、composable、Router、Pinia 或 Vite 代码前，先读 `.agents/skills/vue-best-practices/SKILL.md` 并按任务加载 reference；`vue-router-best-practices` 面向 Router 4，本项目实际使用 Router 5，路由 API 以项目安装版本和官方文档为准。
- **Nuxt Skill 版本约束**：`nuxt` skill 最新版基于 Nuxt 5 beta，本项目实际使用 Nuxt 4 + Nitro 2；Nuxt 5 的 Nitro v3、路由类型化、server 导入等迁移规则不自动适用于本项目，一切 Nuxt API 仍按 §18 第 8 条以官方指南和项目安装版本为准。
- **UI 对齐口径**：页面结构、布局骨架、交互行为与 React 端一致（侧边栏折叠、Header 操作区顺序等）；组件视觉直接用 Nuxt UI 默认风格，不刻意模仿 HeroUI；品牌标识一致；**功能对齐优先于像素级对齐**。

## 22. Svelte 全局组件规范（shadcn-svelte）

> 本节为 Svelte 范围内的更高优先级规则，与 §7.2 相关表述冲突时以本节为准；操作细则见 [`docs/shadcn-svelte-guide.md`](docs/shadcn-svelte-guide.md)。Svelte 端于 2026-12-13 决策新增；**阶段三（上）M0 工程基建与 M1 认证 / 我的账户 / 六模块已实现并通过本地自检与验收修复（2026-12-16），阶段三（下）M2（组织中心 / 公告 / 站内信 / Dashboard）与 M3（偏好设置 / 多标签保活 / 列设置 / 命令面板 / 路由过渡）已实现并通过本地七门禁（2026-12-16），M4 文档收尾与上线准备已完成（演示场默认 ⬜）**；同分支 `feat/svelte-frontend` 全部完成后一次验收、一次合入 `main`、一次部署上线**（状态见 §19）；UI 基准、三态与对齐口径同 §7.1 与 §21 末条。

- **运行形态（硬性）**：Svelte 端是**纯前端**，用 SvelteKit 的 **SPA 模式**（`@sveltejs/adapter-static` + 根布局 `ssr = false`），数据一律经 REST API（默认连接 NestJS，与 React / Vue 同列）；仓库内不得出现 `+server.ts`、`+page.server.ts`、`+layout.server.ts` 与 `server/` 目录——这是 SvelteKit SPA 模式的前提，也是「不写第四个后端」的边界。
- **组件库唯一**：Svelte 统一 **shadcn-svelte**（底层 Bits UI）；**禁止引入** Skeleton、Melt、Flowbite Svelte、daisyUI 等替代库。§7.2 与 ui-spec §18.3 的「禁止 Shadcn」仅约束 React / Next.js。
- **组件优先级（硬性）**：shadcn-svelte 组件 → 项目级自定义组件（基于其原子组件拼装，注释说明原因）→ 第三方 Svelte 组件（必须先评审）。
- **拷入组件按 vendor 代码对待（硬性）**：shadcn-svelte 组件以源码形式落在 `src/lib/components/ui/`（导入别名按 SvelteKit 3 官方约定为 `#lib`；shadcn-svelte 文档与 Skill 示例里的 `$lib` 是旧别名写法，差异处理见指引 §3），只经 CLI 添加与覆盖；业务代码在其外拼装，不改拷入件——确需修改的在文件头注释写明改了什么、为什么。
- **布局**：侧边栏 / 顶栏以 shadcn-svelte 官方 Sidebar 组件与 Dashboard 块为骨架起点；多标签页、命令面板等 Admin 骨架件是项目级自定义组件。
- **主题策略**：直接用 shadcn-svelte 默认 CSS 变量与 `.dark` 暗色机制；不从 React 端移植 token、不建映射层；品牌定制经其 CSS 变量，业务代码只用语义色工具类。
- **配套选型**：服务端状态 `@tanstack/svelte-query`；表格 `@tanstack/svelte-table`；图表 `@unovis/svelte`；图标 `@lucide/svelte`；i18n 直接用 `i18next`（语言包格式与 React / Next 一致）；富文本 `@tiptap/core` + `@tiptap/starter-kit`（原生 Svelte 5 组件包装）+ `dompurify` 消毒；架构图谱 `@xyflow/svelte`；Excel 导出 `write-excel-file`；数字滚动 `@number-flow/svelte`；表单库在 M0 实测定稿并登记 requirements §7.3 之前不引入。依据见指引 §6。
- **代码生成前置检查**：产出前 ① 确认 Skill 可用（`.agents/skills/` 下的 `svelte-core-bestpractices`、`svelte-code-writer`、`shadcn-svelte`）；② 用 `svelte-code-writer` 的 `npx @sveltejs/mcp get-documentation` 查 Svelte 5 / SvelteKit 官方文档，并查 https://shadcn-svelte.com/docs 确认组件与 API，**禁止凭记忆或猜测使用 Svelte / SvelteKit / shadcn-svelte API**。
- **Skill 触发与版本约束**：修改 `.svelte`、`.svelte.ts`、路由或 SvelteKit 配置前，先读 `.agents/skills/svelte-core-bestpractices/SKILL.md` 并按任务加载 reference，产出后跑 `svelte-autofixer`；Skill 与官方文档冲突时以官方文档和项目安装版本为准；SvelteKit 配置写 `vite.config.ts`（SvelteKit 3 起 `svelte.config.js` 不再支持，官方示例为 `vite.config.js`）。
- **SvelteKit 3 已变更的写法（易错）**：环境变量用 `src/env.ts` 的 `defineEnvVars` 加 `$app/env/public` / `$app/env/private`（`$env/*` 系列模块已废弃，SvelteKit 4 移除）；库目录别名是 `#lib`（`$lib` 为旧别名）；脚手架与类型生成交给 `sv` CLI 与 `svelte-kit sync`。训练语料里大量 SvelteKit 2 写法不适用于本项目，拿不准的一律用 `svelte-code-writer` 查官方文档。
- **UI 对齐口径**：页面结构、布局骨架、交互行为与 React 端一致；组件视觉用 shadcn-svelte 默认风格，不刻意模仿 HeroUI；品牌标识一致；**功能对齐优先于像素级对齐**。
