# 扩栈开发计划：契约基建、Java 后端与 Svelte 前端

> **状态（2026-12-18）**：**阶段一、阶段二均已完成验收并合入 `main`**：阶段一为 PR #37（`b1687468`，2026-12-13），阶段二为 PR #39（`cf709793`，2026-12-15）。契约 **v1.14.10**；Java 77/77 契约操作全绿，与 Nest 令牌 / 密码互认，验收补修已随阶段二交付。**阶段三（Svelte）按 2026-12-16 用户明确口径一次交付：阶段三（上，M0 + M1）与阶段三（下，M2–M4）在同一分支 `feat/svelte-frontend` 已全部实现并完成验收修复、文档与上线准备（2026-12-16：M0 11/11、M1 12/13、M2 10/10、M3 6/6），并于 2026-12-17 完成补收尾：两处键盘排序对齐 React，Playground 10 路由落地（9 页演示 + 1 页不支持提示，保留菜单与路径；按用户批准的方案 B 引入 motion + prismjs，并于 2026-12-18 接入 theme-switch-animation 0.8.0 的 Svelte 适配，仅 react-okr-tree 为提示页），本地七门禁、svelte-autofixer 与 GUI / Playwright 冒烟通过；功能矩阵 30 项已实现 🔧（含 Playground），上线后 Playground 转 ✅ 并保留跳过备注；2026-12-18 用户验收通过，上线前门禁与生产构建产物复验通过；PR #40 已 squash 合入 `main`（`f6cebf21`）并首次上线 `svelte.better-admin.cc`，功能矩阵 30 项全部 ✅；**全部阶段执行完成并归档**（本文件与执行文档移入 `docs/archive/`）。各阶段完成情况见 §3.1，子阶段情况见 §3.2；Svelte 任务与验证证据见 [`svelte-dev-plan.md`](svelte-dev-plan.md)。
> **职责**：只存扩栈的执行计划——顺序、阶段门槛、技术验证项、待确认事项。硬性规则不在这里重复，一律指向 [`AGENTS.md`](../../AGENTS.md)（§5、§6、§18、§22）与 [`requirements.md`](../requirements.md) §15；两边不一致时以规则文档为准，并回来修本文。全部执行完成后按 AGENTS §13 归档。
> **怎么用**：只看结论读 §0；推进与合入看 §3.1；开工后按 §3.2 的子阶段顺序做，每段的验收写在各自小节；仍需要你决定或操作的事项在 §10。

---

## 0. 一页摘要

扩栈分三段，按下面的顺序做，每段内部再分成可独立验收的子阶段。

| 段 | 做什么 | 做完的标志 |
| --- | --- | --- |
| **A 契约基建** | 把 `openapi.yaml` 从「一份文档」变成可执行的约束：类型由契约生成、行为由契约测试验证、页面由 GUI 冒烟看住 | 四个前端的接口类型来自契约且 CI 防漂移；同一套契约测试在 Nest / Next / Nuxt 上全绿；四个前端各有一条 GUI 冒烟 |
| **B Java 后端**（Phase 8） | 用 Spring Boot + jOOQ 平行实现全部 77 个操作；只交付代码，不部署 | 同一套契约测试在 Java 上零改动全绿；与 Nest 的令牌、密码哈希互认 |
| **C Svelte 前端**（Phase 9） | SvelteKit SPA + shadcn-svelte，按 M0–M4 对齐功能矩阵的 30 项可适用功能（含 Playground 10 路由：9 页演示 + 1 页不支持提示（theme-switch-animation 0.8.0 的 Svelte 适配已接入）；方案 B） | M0–M4 全部实现并完成后一次验收、合入 `main` 与首次上线 `svelte.better-admin.cc`；终态 30 项全部 ✅（上线后 Playground 转 ✅ 并保留跳过备注） |

**为什么是这个顺序。** 契约基建排第一，是因为 Java 的完成标准是「契约一致性验证全绿」，没有可执行的契约测试就没有验收工具；类型生成又必须在契约测试之前——四个前端的手写类型里有 6 个与契约有实质差异，不先对账，契约测试连「谁对谁错」都判断不了。Java 排在 Svelte 之前，是因为它只依赖契约、不依赖任何待定的 UI 决策，而且契约测试写完立刻就能用上；Svelte 放最后，可以直接拿到现成的 GUI 冒烟来验收。

**调研得到的三个判断（计划制定时的现状，均在阶段一处理完毕）。**

- **契约现在是「文档」，还不是「约束」。** 77 个操作里只有 1 个有 `operationId`；61 个对象 schema 里 19 个（含 `User`、`Role`、`MenuNode`）没声明 `required`；错误码契约登记 53 个、三个实现各有 58 个。所以要先把契约补到可以被机器消费、可以严格校验的程度。
- **三个 TypeScript 后端之间已经有行为差异。** 已登记不修的 4 条（`/permissions` 的 label、`/users` 的 tags、资料的 `phone` 传空串、`/health` 只有 Nest 有），另有 4 项能力只有 Nest 具备（限流、API 访问日志、定时发布、进程内定时任务）。契约测试必须显式登记这些，不能悄悄放宽。
- **Next 与 Nuxt 的服务端目前没有任何「起服务 + 连数据库」的测试**，CI 也没有先例；现有的 `contract-diff` 只比两个实现的只读接口、不进 CI。契约测试套件是从零搭，这是基建里最重的一块。

**怎么推进（已确认）。** 不在 `main` 上开发。契约基建、Java 后端各自一个分支，均已验收合入。Svelte 阶段三（2026-12-16 口径调整）：M0–M4 在同一分支 `feat/svelte-frontend` 上连续推进并已全部完成实现、验收修复、文档与上线准备（M4-1/2/3 完成）；M0–M4 已于 2026-12-18 验收通过，随后一次合入 `main`（`f6cebf21`）并部署上线 `svelte.better-admin.cc`，M4-5 归档完成。每次合入均需你明确授权。阶段内部按子阶段顺序连续推进，自检通过后发进度并继续；A2 的中途确认点已在阶段一完成。分支与部署见 §3.1。

**当前状态（2026-12-18）。** 阶段一、二、三全部完成并已上线/归档：阶段一、二已合入 `main`；阶段三 M0–M4 于 2026-12-18 验收通过，PR #40 squash 合入 `main`（`f6cebf21`）并首次上线 `svelte.better-admin.cc`（`deploy-svelte.yml` 自动初始化 `svelte-release`）；Render `CORS_ORIGINS` 追加 Svelte 域名、EdgeOne 项目（Root `apps/svelte`、Node `24.18.0`、环境变量 `API_BASE_URL`）、DNSPod `svelte` CNAME 与自定义域名绑定均已配置；上线期间修复两处部署问题（jsdom engines 触发 `ERR_PNPM_UNSUPPORTED_ENGINE` → Node 升 24.18.0；EdgeOne 仅把 `/* → /index.html` 当 SPA fallback，`/200.html` 被当普通重写拦截静态资源致白屏 → fallback 与 rewrite 统一改 `index.html`）；功能矩阵 Svelte 30 项全部 ✅；线上只读冒烟五端 5 passed。M0 图标生成用的 Pillow 已解决（本机已装 13.0.0，`static/` 资产已生成）；执行文档与本计划已按 AGENTS §13 移入 `docs/archive/`。

**本机环境**：Node / pnpm、JDK 25、Python（缺 Pillow）与本地隔离 PostgreSQL 已具备，没有 Docker；Maven 由 Wrapper 提供（版本快照见 §2.6）。阶段二已经用本地隔离数据库完成契约复验，完整 CI 仍是合入门禁，不再把「本机只能跑不连库测试」作为当前限制。Svelte 图标任务的 Pillow 缺口另见执行文档 §7。

---

## 1. 已定决策

以下各项已经确认，执行时不再重新讨论。

| 决策 | 来源 |
| --- | --- |
| 新增 Java 后端（`apps/java`）与 Svelte 前端（`apps/svelte`），目录名沿用这两个默认取名 | 用户 2026-12-13 拍板；ADR 0006 |
| Java 用 Spring Boot + jOOQ，表映射由代码生成、不手写；迁移与 Schema 真源仍只在 NestJS 端 | ADR 0007、AGENTS §5 |
| Java 只交付代码、不部署、不提供线上地址；功能与 NestJS 对齐，完成标准是契约一致性验证全绿 | 用户 2026-12-13 确认；requirements §4.6 |
| Svelte 是纯前端，SvelteKit SPA 模式，组件库 shadcn-svelte；默认连接 NestJS API，线上域名 `svelte.better-admin.cc` | 用户 2026-12-13 确认；AGENTS §22、`shadcn-svelte-guide.md` |
| Svelte 按功能矩阵的 M0–M4 分批对齐；2026-12-16 口径调整为 M0–M4 全部完成后一次验收、一次合入 `main`、一次上线演示（取代 M1 完成即上线）；2026-12-17 用户确认 Playground 方案 B（10 路由：9 页演示 + 1 页不支持提示；2026-12-18 接入 theme-switch-animation 0.8.0 的 Svelte 适配，仅 react-okr-tree 为提示页，Playground 行上线后转 ✅ 并保留 react-okr-tree 跳过备注） | `feature-matrix.md` 头部、用户 2026-12-16 / 2026-12-17 确认 |
| 三项契约基建获准先行：框架无关契约测试套件、契约类型生成、Playwright 跨端 GUI 冒烟 | 用户 2026-12-13 确认；requirements §15 |
| 每次只改当前子阶段涉及的技术栈；子阶段门槛是受影响端 build 通过、类型检查 0 error、改动文件 ESLint 0 error、测试全绿 | AGENTS §18 第 12 条 |

---

## 2. 事实依据

§2.1–§2.5 保留 2026-12-13 制定计划时的调查依据，其中阶段一、二待办已完成；当前完成状态见 §3。§2.6 为 2026-12-15 更新的本机环境快照。

### 2.1 契约（`apps/nest/openapi/openapi.yaml`，v1.14.6）

| 项 | 数值 | 对计划的影响 |
| --- | --- | --- |
| 规范版本 | OpenAPI 3.0.3，132 处 `nullable` 写法 | 校验库必须能处理 3.0 的可空写法；不升 3.1 |
| 地址 | `servers` 的地址自带 `/api` 前缀，`paths` 不含 | Java 的 context path 必须是 `/api` |
| 路径 / 操作 | 48 / 77（GET 32、POST 19、PUT 13、DELETE 12、PATCH 1） | Java 的工作量以操作数计 |
| `operationId` | 只有 `getHealth` 有，76 个缺失 | 机器消费契约前必须先补（A0） |
| 命名 schema | 62 个；成功响应里 57 个操作的数据有命名 schema，16 个是空壳对象，3 个内联，1 个无响应体 | 前端用到的内联结构要外提命名（A0） |
| 约束强度 | 61 个对象 schema 里 **19 个没有 `required`**（含 `User`、`Role`、`MenuNode`、`Log`）；371 个顶层属性只有 131 个必填；没有一处 `additionalProperties` | 按契约校验响应现在做不到严格，契约需要补强（A2 的检查点） |
| 错误码 | 契约登记 53 个，三个实现的源码各有 58 个且集合一致；`REFRESH_TOKEN_INVALID`、`MENU_NOT_FOUND` 等 6 个未登记；`Error.code` 不是枚举 | 同上 |
| 权限标注 | 71 个操作带 `x-permission`，9 种取值；6 个仅登录的消费接口未标注 | Java 的权限位校验以它为准，位值定义在 Nest 的 `permissions.enum.ts` |
| 分组 | System 1、Auth 5、Account 6、Permissions 1、Users 8、Roles 8、Menus 7、Dict 9、Logs 4、Depts 7、Posts 6、Directory 1、Notices 9、Notifications 4、Stats 1 | 划分 Java 的 B1–B4 |

### 2.2 后端现状

- **接口覆盖**：Nest 77 / 77，Next 与 Nuxt 各 76 / 77（只缺 `/health`，这是契约明示的：它是 Nest 的保活探针）。
- **鉴权**：三端都支持 Bearer，Next / Nuxt 另外下发 httpOnly Cookie。契约测试可以统一用 Bearer。
- **数据层**：17 张表，主键全是 `text`（nanoid 21 位），没有枚举、CHECK、触发器、视图。特殊列类型有四种：bigint 位掩码、`jsonb`、`timestamptz`、`text[]`；另有 6 个部分唯一索引。
- **迁移**：10 个文件，必须按文件名顺序累加执行（后面的文件改前面建的表）。Nest e2e 的做法是整文件交给驱动执行，并把 `"public".` 改写成测试 schema 名。
- **测试**：Nest e2e 用 Vitest 4.1.12，19 个文件、71 个用例，其中 15 个文件走真实 HTTP。Next 与 Nuxt 的服务端测试都是 service 层单测，不起 HTTP、不连数据库——**按契约操作计，覆盖面接近零**。
- **现有的 `contract-diff`**（`apps/nuxt/scripts/contract-diff.mjs`）：不解析契约，只读 GET 是硬编码的 31 条；让 Nuxt 与 Nest 登录同一账号后逐个比对响应；不涉及写操作，也不进 CI。
- **现存的实现差异**。已登记不修的 4 条：

  | 差异 | Nest | Next / Nuxt |
  | --- | --- | --- |
  | `GET /permissions` 里 `EXPORT` 的 label | 中文「导出」 | 英文键名 |
  | `GET /users` 的 `tags` | 可能是 `null` | 归一为 `[]` |
  | `PUT /account/profile` 的 `phone` 传空串 | 400 | 归一为 `null` |
  | `GET /health` | 有 | 无 |

  另有 4 项能力只有 Nest 具备：接口限流（5 个认证接口）、API 访问日志、公告定时发布（每分钟；Next / Nuxt 是访问列表时才触发）、进程内定时任务。
- **契约与实现不符的两处**：
  - `POST /account/avatar` 契约写 200，Next / Nuxt 返回 200，**Nest 实际返回 201**。
  - 契约把 `User.tags` 定义为不含 `null` 的数组，而 Nest 会返回 `null`。
- **认证**：密码用 bcrypt（成本 10）；刷新令牌在库里存 SHA-256 摘要；两种令牌都是 HS256，载荷是 `sub`、`username`、`ver`、`type`，刷新令牌多一个 `jti`。Java 沿用同一套算法即可与 Nest 共用同一个库。

### 2.3 前端的接口类型现状

- 四个前端各有一份**手写**的 `src/lib/api-types.ts`（Nuxt 在 `app/lib/`），各 57 个导出、约 665 行，合计被 346 个文件、367 条 import 引用，路径统一为 `@/lib/api-types`。
- 四份的导出名完全相同；结构上 51 个一致，**6 个有实质差异**：`User`（react / vue 多一个 `tokenVersion`）、`UserPostSummary`（字段集不同）、`DeptCreateInput` 与 `DeptSortItem`（可选性不同）、`DeptUpdateInput`（一边是独立接口，一边是别名）、`PostCategory`（vue / nuxt 退化为 `string`）。
- `tokenVersion` 是个幽灵字段：Nest 的用户视图不返回它，React 的业务代码也只在注释里提到它。可以直接删。
- 命名上与契约系统性错位：手写用 `XxxInput`，契约用 `XxxRequest`。
- 信封解包、列表查询参数等客户端基建类型是前端自己合成的，契约里没有对应的命名 schema。
- 全仓**没有任何 `data-testid`，也没有 Playwright**。

### 2.4 SvelteKit 3 已变更的写法

这几处与训练语料里大量的 SvelteKit 2 写法不同，已写进 AGENTS §22：

- 库目录别名是 `#lib`（在 `package.json` 的 `imports` 里声明），`$lib` 是旧别名；而 shadcn-svelte 的文档与 Skill 示例仍写 `$lib`。
- 环境变量在 `src/env.ts` 里用 `defineEnvVars` 声明，从 `$app/env/public` 导入；`$env/*` 系列模块已废弃，SvelteKit 4 移除。没有前缀机制，可见性靠 `public: true` 显式声明。
- SPA 模式：`adapter-static` 配在 Vite 配置里并指定 `fallback`，根布局 `ssr = false`。
- 路由过渡的官方入口是 `onNavigate` 回调返回 Promise，配合 `document.startViewTransition`。

### 2.5 版本

| 依赖 | 版本 | 备注 |
| --- | --- | --- |
| Spring Boot | 4.2.0 | 最低 Java 17、兼容到 Java 27（含）；Maven 3.6.3 以上 |
| Spring Boot 托管的版本 | jOOQ 3.21.9、Spring Security 7.2.0、PostgreSQL 驱动 42.7.14、Testcontainers 2.0.5 | 默认跟托管版本，不单独覆盖 |
| Maven | 3.9.16 | 稳定线最新；4.x 还只有候选版。用 Maven Wrapper，不需要单独安装 |
| jjwt-api | 0.13.0 | 待 B0 验证 |
| openapi-generator-maven-plugin | 7.28.0 | 对 Spring Boot 4 的支持待 B0 验证 |
| openapi-typescript | 7.13.0 | 各前端各装一份，精确锁版 |
| @playwright/test | 1.66.0 | 精确锁版 |
| @tanstack/svelte-query | 5.90.2 | 取 5.x 线（其余前端都是 TanStack Query 5.x）；registry 的 `latest` 已是 6.4.10 |
| 其余 Svelte 配套 | 见 `shadcn-svelte-guide.md` §6 | 装之前复核一次最新补丁版 |

### 2.6 本机环境

2026-12-15 复核：Node **v22.23.4**（满足 `@sveltejs/kit@3.5.2` 的 `>=22.17`）、pnpm **12.11.2**、Python **3.13.14**（pip 26.1.2 可用，Pillow 未安装）；Temurin **25.0.5.1 LTS** 位于 `E:\tools\jdk-25`；本地隔离 PostgreSQL 目录 `.zcode/pg/` 已存在，阶段二曾用于契约复验；`C:\Program Files\Google\Chrome\Application\chrome.exe` 存在（`build-assets.py` 所需）。没有 Docker，Maven 用项目 Wrapper。各应用与 CI / 部署的 Node、pnpm 版本仍以各自配置为准，不因本机版本更新而统一升级。Git Bash 下调用 Infisical 时路径参数要加 `MSYS_NO_PATHCONV=1`。

---

## 3. 总览

### 3.1 阶段、分支与合入点

三个阶段按顺序做，**不在 `main` 上开发**；Svelte 按 2026-12-16 口径合并为一次交付（M0–M4 同分支完成，一次验收、一次合入、一次上线）。每次完成本阶段范围并通过你的验收后合入 `main`。下表是阶段完成与合入情况的汇总，历史验收过程见 `progress.md`。

| 合入点 | 分支 | 内容 | 完成情况（2026-12-16） | 部署 / 上线情况 |
| --- | --- | --- | --- | --- |
| 阶段一：契约基建 | `feat/contract-foundation` | A0–A3，另含此前两轮文档改动 | ✅ 已验收并合入 `main`；PR #37，`b1687468`（2026-12-13） | 已完成部署验证与四端线上冒烟；CI 接入 `contract`、`e2e-smoke` |
| 阶段二：Java 后端 | `feat/java-backend` | B0–B5 及验收补修 | ✅ 已验收并合入 `main`；PR #39，`cf709793`（2026-12-15） | Java 只交付代码，不部署；随交付更新的文档站内容按目录触发部署 |
| 阶段三（上）：Svelte | `feat/svelte-frontend` | M0 + M1 | ✅ 已实现并完成验收修复（2026-12-16，M0 11/11、M1 12/13）；与阶段三（下）同批合入 | 随阶段三（下）于 2026-12-18 统一首次上线 `svelte.better-admin.cc` |
| 阶段三（下）：Svelte | `feat/svelte-frontend`（同一分支） | M2–M4 | ✅ M2、M3 完成（10/10、6/6）；M4-1 Playground 10 路由（9 页演示 + 1 页不支持提示）与两处键盘排序完成、M4-2 文档与现状复核、M4-3 上线配置核对完成，验收修复与补收尾完成（2026-12-17，19/21）；M4-4/M4-5 完成（21/21），2026-12-18 用户验收通过 | ✅ 2026-12-18 squash 合入 `main`（`f6cebf21`）并首次上线 `svelte.better-admin.cc`；线上冒烟通过，M4-5 归档完成 |

阶段三（上）与（下）共用 2026-12-15 从 `main@cf709793` 切出的 `feat/svelte-frontend`；原计划的 `feat/svelte-m2-m4` 不再新建。M0–M4 已在该分支完成实现、验收修复与文档同步，2026-12-18 随 PR #40 squash 合入 `main`（`f6cebf21`）并首次上线，M4-5 归档完成；分支已删除。

- **为什么是一个阶段一个分支，而不是 15 个子阶段各开一个**：每次合入 `main` 都会按目录触发线上部署，也会多一轮验收。
- **为什么 Svelte 改为一次合入**：用户 2026-12-16 明确口径：M0–M4 全部做完并验收通过后再一次性合入 `main` 与部署上线；此前「M1 完成即上线、分两次验收 / 合入 / 上线」的安排取消。
- **为什么每次合入后重新拉分支**：仓库只允许 squash 合并，合入后分支自动删除，旧分支不能接着用。
- **分支上怎么跑 CI**：CI 只在「有指向 `main` 的 PR」或「push 到 `main`」时运行。阶段分支推送后开一个草稿 PR，CI 随每次推送运行；阶段完成时转为正式 PR 交你验收。
- **阶段进行中 `main` 有变化**（例如 Dependabot 的安全更新合入）：在阶段合入前把 `main` 同步进分支，重跑 CI。
- **两轮文档改动的归属**：不单独合入，作为阶段一分支的第一批提交随阶段一合入。这样阶段一可以直接开工，也少一轮 Nest、Nuxt、website 的部署；代价是 `main` 上的规则文档要到阶段一合入后才更新，在此之前以分支上的版本为准。
- **提交与合入的边界**：阶段分支上的提交、推送、开草稿 PR 属于执行；合入 `main` 每次都要等你验收并明确说「合入」，由你在 GitHub 上合并或授权我合并。
- **回滚**：一次合入对应一个 squash 提交，出问题时 revert 这一个提交即可整体回滚。

### 3.2 子阶段顺序

子阶段是阶段内部的工作顺序与自检点，不是各自开分支、各自合入的单元。阶段一、二已完成；Svelte 在 `feat/svelte-frontend` 上完成 M0 → M1 → M2 → M3 → M4-1/2/3、验收修复与 2026-12-17 补收尾（两处键盘排序 + Playground 10 路由），仅余 M4-4 整体验收 / 合入 / 上线与 M4-5 归档。A2 的两份清单确认已完成。

| 子阶段 | 内容 | 规模 | 自检点（阶段验收时逐项核对） | 完成情况 |
| --- | --- | --- | --- | --- |
| A0 | 契约对账与元数据补全 | 76 个 `operationId`、对账 8 处 | 契约 v1.14.7；对账结论表 | ✅ 已完成，随阶段一合入 |
| A1 | 契约类型生成 | 四个前端 | 类型来自契约，CI 防漂移 | ✅ 已完成，随阶段一合入 |
| A2 | 框架无关契约测试套件 | 77 个操作 | 清单确认完成；三个目标全绿 | ✅ 已完成，随阶段一合入 |
| A3 | Playwright 跨端 GUI 冒烟 | 四个前端 | 四端全绿 | ✅ 已完成，随阶段一合入 |
| B0 | Java 环境与技术验证 | 6 项 | 每项有「可行」或「回退」结论 | ✅ 已完成，随阶段二合入 |
| B1 | 横切设施、骨架与认证闭环 | 6 个操作 | System + Auth 全绿，令牌互认 | ✅ 已完成，随阶段二合入 |
| B2 | 核心管理六模块 | 37 个操作 | 全绿 | ✅ 已完成，随阶段二合入 |
| B3 | 组织、通讯录、统计、我的账户 | 21 个操作 | 全绿 | ✅ 已完成，随阶段二合入 |
| B4 | 公告与站内信 | 13 个操作 | 77 个操作全绿 | ✅ 已完成，随阶段二合入 |
| B5 | Java 收尾与文档同步 | — | feature-matrix 的 Java API 列 100% | ✅ 已完成，验收补修随阶段二合入 |
| M0 | Svelte 工程基建与骨架 | 13 项技术验证 | 每项有结论，四绿入 CI | 🔧 自检通过并完成验收修复（11/11，2026-12-16）；13 项验证结论见指引 §8 |
| M1 | 认证、我的账户与六个核心管理模块 | 功能矩阵累计 14 行 | 与阶段三（下）一并验收；上线后复查 | 🔧 M1-1～M1-12 已完成实现、通过本地自检并完成验收修复（2026-12-16）；M1-13 改为阶段三全部完成后统一验收、首次合入与上线（待用户指令） |
| M2 | 组织中心 8 项 + Dashboard | 累计 24 行 | 阶段三（上）验收修复后按用户指令启动（同分支） | 🔧 已完成实现并通过本地七门禁（2026-12-16，10/10） |
| M3 | 偏好、多标签、列设置、命令面板、路由动画 | 累计 28 行 | 偏好与交互验收 | 🔧 已完成实现并通过本地七门禁（2026-12-16，6/6）；2026-12-17 补标签栏与列设置键盘排序 |
| M4 | Playground（10 路由）与文档收尾 | 30 项可适用功能（含 Playground 9 页演示 + 1 页不支持提示） | 30/30；随阶段三统一次上线验证，上线后 Playground 转 ✅ 并保留跳过备注 | 🔧 M4-1 已完成（Playground 10 路由 + 两处键盘排序）；M4-2 文档与现状复核、M4-3 上线配置核对完成，验收修复与补收尾完成（2026-12-17）；2026-12-18 验收通过；M4-4/M4-5 待合入上线后完成 |

---

## 4. 阶段 A：契约基建

### A0 契约对账与元数据补全

**目标**：让契约可以被机器稳定地消费，并把前端手写类型与契约的分歧一次查清。

1. **补 `operationId`**（76 个）。命名用「资源 + 动作」（如 `authLogin`、`usersCreate`），与 tag 保持一致。纯元数据，不改任何线上行为。
2. **外提内联结构**。只外提前端别名层要用的那几处（预计 5–8 个：刷新响应、`User` 里内联的角色与岗位摘要、部门排序项、列表信封的数据部分），其余内联不动。
3. **对账**，共 8 处差异，归成 5 类：

   | # | 差异 | 怎么处理 |
   | --- | --- | --- |
   | 1 | `User.tokenVersion` | 删除（幽灵字段，见 §2.3） |
   | 2 | `UserPostSummary`、`PostCategory` | 以契约与 Nest 的实际响应为准，修正偏离的一端 |
   | 3 | `DeptCreateInput`、`DeptUpdateInput`、`DeptSortItem` | 可选性以契约的 `required` 为准 |
   | 4 | `User.tags` 的可空性 | 契约补上 `nullable`，对齐 Nest 的实际行为（文档修正） |
   | 5 | `POST /account/avatar` 的成功状态码 | 按 §10 第 8 项：改 Nest，让它返回 200 |

   **发现契约与服务端行为不符、且不属于以上范围的，停下来报告，不擅自改契约**——那属于五端都要评估的契约变更。
4. 契约版本 v1.14.6 升到 v1.14.7，并同步版本号的全部出处：Nest 的 `main.ts` 里为接口文档页写死的版本号、`launch-runbook.md` 的契约冒烟说明（那里还写着 v1.14.0）等。

**不在 A0 做的事**：补 `required`、登记缺失的错误码。这两项改动面大，放到 A2 有了测试保护之后做，并作为一个需要你确认的检查点。

**验收**：契约文件通过格式校验；`contract-diff` 结果不变。Nest 的接口文档页由代码注解生成、不读这份 YAML，所以 A0 在 Nest 里只有两处改动——写死的版本号，以及让头像上传接口返回 200 的一行代码。这两处合入后 Nest 会重新部署一次。

### A1 契约类型生成

**目标**：四个前端的接口类型从契约生成，杜绝手写漂移。

- 四个前端各自加开发依赖 `openapi-typescript`（同一版本精确锁定），各自一个脚本 `gen:api-types`，读取 Nest 目录下的契约生成 `src/lib/api-types.generated.ts`（Nuxt 在 `app/lib/`）。生成物提交入库。
- 现有 `api-types.ts` **保留文件名与全部导出名**，内部改成别名层：手写名指向契约 schema，例如 `CreateUserInput` 即 `components["schemas"]["UserCreateRequest"]`。346 个文件的 import 一行不动，业务代码零改动。
- 契约里没有的客户端基建类型继续手写，在文件里与别名区分开。
- 生成物按各端自己的 Prettier 风格格式化（vue / nuxt 无分号），不进 ESLint。
- CI 加漂移检查：重新生成后工作区必须无差异。

**验收**：四端 build、类型检查、ESLint、测试全绿；生成物可重现；`api-types.ts` 里不再有与契约重复的手写结构；没有任何运行时改动。

**预期中的返工**：切换后会暴露一批类型错误（契约比手写更严、可空性不同）。逐个按契约修正用法；若再次发现契约与实际行为不符，按 A0 的口径停下来报告。

### A2 框架无关契约测试套件

**目标**：一套黑盒 HTTP 测试，给定一个 base URL 就能跑，用来证明任意实现「与契约一致」。它既是 Java 的验收工具，也是今后改契约时的回归网。

**第一个交付物是两份清单**。发出后我继续做不依赖它们的准备（测试骨架、实例矩阵、环境脚本），等你确认后再写断言、再做契约补强。这是全计划唯一需要中途确认的地方：

- **用例清单**：按操作列出的场景表。
- **契约缺口清单**：哪些 schema 缺 `required`、哪些错误码没登记、哪些操作缺错误响应声明，以及补强方案。补强会让契约升一个小版本。

**设计要点**：

- **位置**：`tests/contract/`，独立的 pnpm 项目、自带 lockfile（§10 第 14 项）。
- **技术**：Vitest 4（与各端同版本线）加契约加载与 Schema 校验库。契约是 3.0.3，选型时必须验证能处理 `nullable`；开工时定稿并登记依赖评审。
- **三类用例**：结构（被调用操作的请求体与响应体按契约校验）；行为（把 Nest e2e 的 15 个 HTTP 用例文件改写成黑盒步骤——登录、刷新轮换与重放、登出、RBAC 的 403、super_admin 保护、参数校验的 400、分页排序等）；覆盖报告（77 个操作逐个标注「已覆盖」或「有意不覆盖及原因」）。
- **实例矩阵**：演示模式与限流都是进程级开关，黑盒测试只能靠「怎么启动实例」控制。每个目标起两个实例——主实例把两者都关掉跑主流程，另一个两者都开，跑只读守卫与 429 的用例。
- **每个目标一套库**：同一个 PostgreSQL 容器里每个目标一个数据库，互不干扰。套件不依赖「各实现的 id 相同」这类前提。
- **夹具走接口**：受限角色、普通用户等通过 API 由管理员创建，不直写数据库。
- **断言口径**：
  - 先校验响应是 JSON（Next / Nuxt 未实现的路径会返回 HTML 且状态码是 200）；
  - 结构按契约校验；
  - 校验类错误只断言状态码与 `code`，不断言 `message` 文案（Nest 的文案来自校验库的英文默认值）；
  - 易变字段（时间、IP 等 8 个）只断言键存在。
- **豁免清单**：§2.2 的 4 条已登记差异与 4 项 Nest 独有能力显式登记，标明对哪些目标豁免。
- **时序**：定时发布在三端触发方式不同，用轮询等结果；统计的日界用例避开零点前后运行。
- **环境搭建脚本与 A3 共用**：一条命令在 CI 里拉起 Nest、Next、Nuxt。
- **可复用的现成资产**：Nest e2e 的建库流程、CI 里带 TLS 的 PostgreSQL 容器启动段、e2e 的登录与请求助手、`contract-diff` 的易变字段清单。
- **不在范围**：Nest e2e 里的白盒与基础设施用例（SSL、优雅停机、日志落库等）留在 Nest；`contract-diff` 保留不动。

**验收**：CI 里对 Nest、Next、Nuxt 三个目标全绿；覆盖报告里没有未说明的未覆盖操作；豁免清单之外的差异如实标红（处理口径见 §10 第 17 项）。

### A3 Playwright 跨端 GUI 冒烟

**目标**：四个前端各有一条稳定的冒烟，看住「登录、首屏、若干模块页、登出」这条主干。Svelte 上线时直接加一个目标。

- **位置**：`tests/e2e/`，`@playwright/test` 精确锁版，只用 Chromium。
- **用例保持很小**（每个前端 5–8 步）：登录页可达；快捷登录管理员；控制台渲染出关键区域；侧边栏有核心菜单；逐个打开两三个模块页，断言标题与表格骨架；切换明暗；登出回到登录页。
- **定位**：用角色加可访问名称，默认中文语言包。第一版不新增 `data-testid`（§10 第 16 项）。
- **目标环境**：CI 本地全栈，复用 A2 的环境脚本——React / Vue 构建成静态站点并指向 CI 里的 Nest，Next、Nuxt 各自启动。线上四个演示站的只读冒烟做成手动触发的 workflow。
- **稳定性**：失败重试 1 次，失败时附 trace 与截图，用例之间不共享状态。

**验收**：四端在 CI 全绿；连续 5 次 PR 运行没有偶发失败（如实记录，不达标就继续收敛用例）。

---

## 5. 阶段 B：Java 后端（Phase 8）

### B0 环境与技术验证

一次性验证，结论回写本文；反直觉的行为沉淀到 `mechanisms.md`。

**六项结论（2026-12-14，全部「可行」，零回退）**：

| # | 验证什么 | 通过标准 | 结论 |
| --- | --- | --- | --- |
| 1 | JDK 就位 | `java -version` 可用 | ✅ Temurin **25.0.5.1 LTS** 免安装版（清华镜像），`E:\tools\jdk-25`，不改系统 PATH |
| 2 | 工程骨架 | 生成的 Spring Boot 4.2.0 空项目经 Maven Wrapper 构建通过 | ✅ start.spring.io 生成（groupId `cc.betteradmin` / artifact `better-admin-java` / Java 25），Wrapper 钉 3.9.16，`verify` 全绿；空项目需在测试资源排除 DataSource 自动配置（classpath 有 jooq+pg 驱动但无数据源 URL，标准现象） |
| 3 | jOOQ 表映射的生成输入 | 见下 | ✅ **DDLDatabase 可行**，但要过 antrun 预处理转译：H2 的 `text` 即 clob（主键不可索引，本项目主键全是 text）、`"public".` 限定与 H2 大写 `PUBLIC` 不匹配、`jsonb` 不存在、且 jOOQ 3.21.9 的 DDLDatabase **没有** `translation` 属性——转译（`text[]→varchar array` 先行、`text→varchar`、`jsonb→varchar`、剥 `"public".`）由 maven-antrun-plugin 拷贝到 `target/ddl-input/` 完成，`scripts` 用相对路径（`${project.basedir}` 在嵌套 properties 里不插值且静默 0 表，坑见 mechanisms §57）。17 表全绿，类型映射正确 |
| 4 | 契约生成 Java 接口与模型 | `spring` 生成器只出接口与模型，对 Spring Boot 4 适配正常，校验注解正确 | ✅ openapi-generator 7.28.0（interfaceOnly + useTags + useBeanValidation）：**77/77 操作**生成 15 个 Api 接口 + 104 模型 + ApiUtil + EnumConverterConfiguration；jakarta 命名空间、`@NotNull` 等校验注解正确，编译全绿。无需回退。注意 supporting files 要保留（`generateSupportingFiles=false` 会砍掉接口引用的 `ApiUtil` 导致编译错） |
| 5 | 与 Nest 的互认 | Nest 签发的访问令牌 Java 能验证，反之亦然；Nest 写入的 bcrypt 哈希 Java 能校验 | ✅ **双向全绿**：方向 1（Nest→Java）固化为 `TokenInteropTest` 4 用例（夹具由 Nest 真实 `JwtService` + bcrypt 生成、入库）；方向 2（Java→Nest）当次实测通过。共用数据库前提成立 |
| 6 | CI | 新增 `java` job（`actions/setup-java` 按仓库惯例钉 SHA），并接入 `gate.needs` | ✅ setup-java v6 钉 SHA、temurin 25、cache maven、`./mvnw -B verify`（jOOQ 走 DDLDatabase，无数据库需求）；契约测试对 Java 目标的断言按计划留 B1 接入 |

第 3 项的做法已按原计划先试 `DDLDatabase` 并通过，但**与原预估不同**：部分唯一索引与 `USING btree` 在 jOOQ parser + H2 2.4.240 下确实能解析；真正卡住的是 H2 把 `text` 当 clob（主键不可建索引，本项目主键全是 text）、`"public".` 限定与 H2 大写 `PUBLIC` 不匹配，两者连同 `jsonb` 一起由 antrun 转译解决；两种做法都符合 ADR 0007，最终无需走「连库 JDBC 生成」的回退。

第 4 项通过的话，控制器直接实现生成的接口：**缺一个操作就是编译错误**，「契约全量」由编译器保证。

### Java 行为对齐清单

以下是通读 Nest 源码后整理的、最容易产生行为差异的 10 个点，B1–B4 全程对照。实施时以 Nest 代码为准。

| # | 差异点 | Nest 的行为 | Java 要做的 |
| --- | --- | --- | --- |
| 1 | 时间序列化 | JSON 里是 UTC、毫秒精度、`Z` 结尾；库里的微秒读出时是截断而不是四舍五入 | 统一转 UTC 并截到毫秒后再序列化 |
| 2 | 日界与时区 | 统计固定 UTC+8；定时任务显式用 `Asia/Shanghai`；公告的 `publishTime` 允许省略秒 | 不依赖 JVM 默认时区；放宽对省略秒的时间的解析 |
| 3 | 排序与分页 | 文本列按数据库的排序规则比较，多数带 `created_at DESC, id DESC` 兜底；个别名单在内存里按拼音序排序并分页；搜索词不转义 `%` 与 `_` | 逐个列表对照，不要套统一的排序规则 |
| 4 | 软删除过滤 | 没有全局过滤，每条查询手工加，而且各处口径是刻意不同的 | 不做全局过滤器，按用例逐处对照 |
| 5 | 位掩码与 bigint | `-1` 与 `2^63-1` 等价；对外一律是十进制正数字符串，超管是 `9223372036854775807`；唯独 `/permissions` 的 `bits` 是数字 | 序列化前先归一，保留这一处数字与字符串的区别 |
| 6 | 校验错误体 | 只有 `code` 与 `message`；未知字段被静默剥离 | 规则与 `code` 要复刻；`message` 文案不逐字复刻 |
| 7 | 事务与并发 | 20 处事务、5 处行锁；唯一冲突靠约束名映射成业务码；有一例要求并发下令牌版本精确加 2 | 从 `PSQLException` 取约束名复刻映射；行锁位置逐处对照 |
| 8 | 文件上传 | 超限的 413 在读取过程中就截断，并且不写 error 日志；JSON 请求体上限 100kb | Spring 默认解析完才报超限，要显式配置并核对状态码、响应体与日志行为 |
| 9 | 限流与取 IP | `trust proxy 3`（取转发头右起第 3 个）；限流按「处理方法 + IP」分桶；超限后封锁 60 秒；带 `X-RateLimit-*` 与 `Retry-After` | Spring 取最左的转发头（可伪造），要手写；限流算法照做 |
| 10 | 跨域、安全头与路由匹配 | 路由大小写不敏感、尾斜杠不严格；登出是 204 空体；数据为空时信封是 `{ data: null }`；安全头见 `common/security-headers.ts` | 逐项配置成一致，用契约测试里的响应头断言看住 |

### B1 横切设施、骨架与认证闭环（System 1 + Auth 5）

横切设施是所有模块的地基，Nest 这部分约 850 行，所以放在第一个子阶段一次搭好，后面只写业务。

- 目录对照 Nest 的分层：`controller`、`service`、`repository`、`config`、`security`。
- 配置键名对齐 Nest：`DATABASE_URL`、`JWT_SECRET`、`JWT_EXPIRES_IN`、`JWT_REFRESH_SECRET`（留空回退）、`REFRESH_EXPIRES_IN` 与 `_SHORT`、`DEMO_MODE`、`PORT`、`CORS_ORIGINS`、`SUPABASE_*`，以及限流与日志的开关。
- 横切件：context path `/api`、统一错误体与错误码映射、响应信封、参数校验的错误形状、跨域、安全响应头、限流、演示模式只读守卫、API 与错误日志。
- 认证五个操作：登录、演示快捷登录、me、刷新（轮换与重放检测）、登出；令牌版本失效机制对照 Nest 的 `token-version` 用例。

**验收**：契约测试里 System 与 Auth 的用例在 Java 上全绿；跨实现的令牌互认用例通过。

### B2 核心管理六模块（37 个操作）

Users 8、Roles 8、Menus 7、Permissions 1、Dict 9、Logs 4。

**验收**：对应契约用例全绿；super_admin 的两项保护、「最后一个活跃超管不可移除」的不变量、位掩码聚合的口径都与 Nest 一致。

### B3 组织、通讯录、统计与我的账户（21 个操作）

Depts 7、Posts 6、Directory 1、Stats 1、Account 6。其中两处要对准 Nest 的既有口径：头像上传的服务端中转（Supabase Storage，密钥只在服务端）、统计聚合的 UTC+8 日界。

### B4 公告与站内信（13 个操作）

Notices 9、Notifications 4。**这是 Nest 里最大也最复杂的模块**：五张表、多处递归查询与窗口函数、状态机、定时发布、在内存里排序分页的名单。单独成一个子阶段。

**验收**：契约测试 77 个操作全绿。

### B5 收尾与文档同步

- 定时任务（日志清理、刷新令牌清理、公告定时发布）、优雅停机。
- 仓库接入：`.env.example`、`.gitignore`、README；`scripts/check-env.mjs` 加 `java` 条目；`scripts/sync-versions.mjs` 支持 `pom.xml`（现在它只认 `package.json`，Java 目录会被静默跳过）；Dependabot 条目。
- 文档：AGENTS §9 / §16 / §19、requirements、GLOSSARY、progress、文档站的现状表述；feature-matrix 的 Java API 列全部置 ✅。

**验收**：CI 的 `java` job 稳定全绿；feature-matrix 的 Java API 列 100%；文档里的现状表述全部更新。

**B1–B5 验收结论（2026-12-15，`feat/java-backend` 分支）**：

| 子阶段 | 内容 | 验收结果 |
| --- | --- | --- |
| B1 | 横切设施、骨架与认证闭环 | ✅ System 1 + Auth 5 全绿；原生 `Mac(HmacSHA256)` 手写 JWT 与 Nest 任意长度密钥互认；响应信封 / 错误码 / 校验错误形状 / CORS / 安全头 / 限流 / 演示只读守卫 / API 与错误日志齐备；`TokenInteropTest` 4 用例 + `JwtServiceTest` 3 用例 |
| B2 | 核心管理六模块 37 操作（Users 8 / Roles 8 / Menus 7 / Permissions 1 / Dict 9 / Logs 4） | ✅ 对应契约 spec 全绿；super_admin 两项保护、最后活跃超管不变量、位掩码聚合口径与 Nest 一致 |
| B3 | 组织、通讯录、统计与我的账户 21 操作（Depts 7 / Posts 6 / Directory 1 / Stats 1 / Account 6；组织三模块以 B2.5 提交先行落地） | ✅ 全绿；头像上传服务端中转（Supabase Storage，缺凭据 500 AVATAR_UPLOAD_FAILED / 413 / 400）、统计 UTC+8 日界显式计算 |
| B4 | 公告 9 + 站内信 4 | ✅ 全绿；状态机 / 范围三粒度动态解析 / 窗口函数最近已读 / 催办 24h 防频 / 定时发布（每分钟扫描） |
| B5 | 收尾与文档同步 | ✅ 定时任务（日志清理、refresh_tokens 清理、公告定时发布）与优雅停机；`.env.example` / README / `check-env.mjs` / `sync-versions.mjs`（pom.xml）/ Dependabot / CI 全量契约；feature-matrix 的 Java API 列全部 ✅、文档现状表述同步 |

契约测试结果：`tests/contract` 全量 **8 个 spec 文件 / 54 用例全绿、77/77 操作覆盖**（本地隔离 PG 17.6 与 CI `java` job TLS PG 16 各验证一次；本地复跑需清 `node_modules/.vite` 避免 Vitest 历史失败排序导致 `zz-coverage` 先跑）。已知限制：Java 端不部署、不做线上冒烟；接口文档页按 §10.4 第 27 项默认不做；本机无 Docker 时数据库集成 / 契约测试只在 CI 跑。新增反直觉结论沉淀 `mechanisms.md` §58。

---

## 6. 阶段 C：Svelte 前端（Phase 9）

**当前完成情况**：Svelte M0–M4 已全部完成实现、本地自检、验收修复、文档与上线准备（2026-12-16：M0 11/11、M1 12/13、M2 10/10、M3 6/6），2026-12-17 完成补收尾：两处键盘排序对齐 React，Playground 10 路由落地（9 页演示 + 1 页不支持提示）；按 2026-12-16 用户明确口径，阶段三（上）+（下）合并为一次交付：同一分支 `feat/svelte-frontend` 全部完成后一次验收、一次合入 `main`、一次部署上线（2026-12-18 验收通过，PR #40 合入 `f6cebf21` 并首次上线 `svelte.better-admin.cc`），功能矩阵 30 项全部 ✅，M4-5 归档完成。任务勾选与验证证据见已归档的执行文档 [`svelte-dev-plan.md`](svelte-dev-plan.md)，功能完成状态仍以 `feature-matrix.md` 为准。

里程碑定义以 `feature-matrix.md` 头部为准，下表把 30 行功能分配到各里程碑。

| 里程碑 | 功能矩阵的行 | 合计 |
| --- | --- | --- |
| M0 | 全站 i18n、主题系统、错误页、异常页菜单、路由权限守卫 | 5 |
| M1 | 认证、演示模式、我的账户、用户、角色、权限、菜单、字典、日志管理 | 9 |
| M2 | 组织管理、岗位、通讯录、公告管理、我的公告、站内信、架构图谱、Excel 导出、Dashboard | 9 |
| M3 | 偏好设置、多标签页、DataTable 列设置、命令面板、路由过渡动画 | 5 |
| M4 | Playground 演示场（10 路由：9 页演示 + 1 页不支持提示） | 1 |
| 贯穿 | 前端纯逻辑回归测试 | 1 |

### M0 工程基建与骨架

- 脚手架：`npx sv create` 选 TypeScript；`adapter-static` 加 SPA 模式；`#lib` 别名；shadcn-svelte 初始化。
- 基础件：接口客户端（含 401 刷新与并发去重）、认证状态（runes）、路由白名单与守卫、`i18next` 加复用 React 语言包与 `sync-locales` / `check-locales`、主题三态、错误页、布局骨架（侧边栏与顶栏）。
- **可直接平移的框架无关逻辑**：标签页模型、路由白名单、密码校验、日期格式化、权限计算、菜单工具、公告时间处理、组织架构图布局等（React 端 `src/lib` 与 `features/*` 下的纯 TS 文件，连同它们的单测）。
- **必须重写**：zustand 的六个 store、页面保活的呈现层、路由守卫、命令面板、表格与列表层、i18n 装配层。
- 指引 §8 的 13 项技术验证在本里程碑内逐项给出结论。
- 仓库接入：CI 矩阵、`edgeone.json` 与部署 workflow（先不切域名）、图标脚本扩展、README、`.env.example`、Dependabot。

**验收**：build、`svelte-check`、ESLint、测试全绿并接入 CI；未登录访问受保护路由被拦截；深链刷新返回 200；明暗与中英切换生效。

### M1 认证、我的账户、六模块（并入阶段三统一交付）

九行功能，外加 DataTable 的基础组合件（列设置留到 M3）。首发文档与 GUI 冒烟已在 M1 完成，随阶段三统一交付验收、合入与首次上线。

**验收（2026-12-16 口径）**：M0 + M1 功能与自检、验收修复通过，Svelte GUI 冒烟加入 CI；M1 曾通过 M0 已有的主题入口验证深色切换，M3-4 补齐命令面板后五端统一走 Ctrl+K 断言。首发文档、部署配置与平台准备已就绪，随阶段三 M2–M4 全部完成后一并验收、合入 `main` 并部署上线。

**上线验收结果（2026-12-18）**：已按 §7.4 首次上线，`https://svelte.better-admin.cc` 可访问并通过 §8.3 冒烟（深链回退 200 + HTML、静态资源 MIME 正确、线上 chunk 内联 `https://api.better-admin.cc/api` 且 `localhost:3000` 零残留、CORS 回显正常）；feature-matrix 的 Svelte 列 30 项可适用功能全部 ✅（Playground 保留 `react-okr-tree` 跳过备注）；五端线上只读冒烟 `e2e-prod-smoke` 5 passed；过程文档已归档。

### M2 组织中心 8 项 + Dashboard

九行功能。图表用 `@unovis/svelte`，口径对齐 Vue 端。

### M3 偏好、多标签、列设置、命令面板、路由动画

五行功能。其中**页面保活是整个 Svelte 阶段最大的工程风险**——Svelte 没有对应 KeepAlive 的原语，池的算法可以平移，渲染壳要重写（指引 §8 第 7 项的验证在 M0 先给结论）。

### M4 Playground（可选）与文档收尾

2026-12-17 按用户批准的方案 B 完成 Playground 移植：Svelte 新增通用依赖 `motion@13.2.0`（vanilla）与 `prismjs@1.30.0`、dev `@types/prismjs@1.26.6`；2026-12-18 新增通用依赖 `theme-switch-animation@0.8.0`（精确锁版，`pnpm-workspace.yaml` 因发布不足 24h 临时放行），使用其 `theme-switch-animation/svelte` 适配接入既有 `designTheme` store，将 `theme-switch-animation` 由提示页改为演示页；当前 9 页按 React 基准演示（code-block / number-flow / animated-counter / fluid-orb / grid-reveal / matrix-orb / github-activity / loaders / theme-switch-animation），仅 `react-okr-tree` 因无 Svelte 包保留菜单与路径并展示「当前插件 react-okr-tree 不支持 Svelte」提示（文案走 Svelte 本地常量，不改语言包 JSON）；同时补齐标签栏与 DataTable 列设置两处键盘排序。收尾：复核 M1 已更新的 Svelte 介绍页与全仓现状表述，补齐 M2–M4 的功能说明；阶段三全部完成后提交一次验收，得到明确授权后 squash 合入 `main` 并部署上线，部署后复跑线上冒烟。首发文档已在 M1 完成，不延后到 M4。

---

## 7. 横切事项

### 7.1 CI

现有 job（2026-12-15）：`app`（26 个组合）、`nest-e2e`、`isomorphic-drift`、`contract`、`e2e-smoke`、`java`、`gate`（`gate.needs` 已含 `contract`、`e2e-smoke`、`java`）。阶段一、二已接入的 job 不再重复列出；Svelte 需要改动的是：

| 项 | 内容 | 做在哪 |
| --- | --- | --- |
| `app` 矩阵 | 加 Svelte 组合：`lint`、`check-locales`、`check:api-types`、`typecheck`、`test`、`build`（pnpm 12.3.4，与 Nuxt 同线），组合数注释 26 → 32 同步更新 | M0-10 |
| `e2e-smoke` | 安装与构建 `apps/svelte`（构建期 `API_BASE_URL` 指向本地 Nest）、起 4175 预览、`CORS_ORIGINS` 追加 `http://localhost:4175`、Playwright 加 `--project=svelte`；`tests/e2e/playwright.config.ts` 加 svelte 项目 | M1-11 |
| `e2e-prod-smoke.yml` / `playwright.prod.config.ts` | 加 svelte 目标（`https://svelte.better-admin.cc`），上线后纳入线上只读冒烟 | M1-13（随阶段三统一次上线后启用） |

`isomorphic-drift` 只比较 React 与 Next，`contract` 与 `java` 不涉及纯前端，均不用改。`deploy-svelte.yml` 仿 `deploy-react.yml` 的 release 分支模式，在 M0-10 准备。

### 7.2 版本同步

`scripts/sync-versions.mjs` 动态枚举 `apps/*` 下的 `package.json`，Svelte 端什么都不用改；Java 端要扩展到 `pom.xml`（B5）。`release.yml` 只校验根版本，这一点不动。

### 7.3 品牌图标

`assets/logo/build-assets.py` 的端清单、各端 PNG 清单、webmanifest 循环都要加 Svelte；脚本输出路径写死为 `public/`，SvelteKit 的静态目录与 HTML 模板里的 head 声明在 M0 按官方文档确认。脚本里的 Chrome 路径写死在 `C:\Users\Administrator\…`，2026-12-15 已确认该文件存在；Pillow 未安装，见执行文档 §7。

### 7.4 Svelte 上线步骤（阶段三全部完成并合入 `main` 后）—— ✅ 2026-12-18 已完成

1. **先改跨域**：Render 上 Nest 的 `CORS_ORIGINS` 追加 `https://svelte.better-admin.cc`。它一旦设置就整体替换内置白名单，漏了则所有请求被拦。本地开发端口 5175 与线上域名 `https://svelte.better-admin.cc` 同时加进 `main.ts` 的内置白名单（与 React / Vue 保持一致）。
2. 初始化 `svelte-release` 分支；EdgeOne 新建项目，根目录 `apps/svelte`，生产环境关联该分支，预览环境自动部署保持关闭。
3. EdgeOne 环境变量里显式配 API 地址——它是构建期内联的，漏配等于线上请求打到 `localhost`。
4. DNSPod 给 `svelte` 加 CNAME，指向 EdgeOne 给的接入值。
5. 验收顺序：深链刷新、登录全链路、爬线上 chunk 确认 API 地址、原有四端互不受影响。

> **执行记录（2026-12-18）**：① Render `CORS_ORIGINS` 已追加 `https://svelte.better-admin.cc`（预检回显三端正常）；② `svelte-release` 由 `deploy-svelte.yml` 在合入 `main` 时自动初始化；③ EdgeOne 项目 Root `apps/svelte`、构建期环境变量 `API_BASE_URL=https://api.better-admin.cc/api`，两次构建问题已修（`nodeVersion` 22.21.1 → 24.18.0；SPA fallback 与 rewrite destination `/200.html` → `/index.html`）；④ DNSPod `svelte` CNAME → EdgeOne 接入值并绑定自定义域名；⑤ 线上冒烟通过，五端 `e2e-prod-smoke` 5 passed。
6. 回写 `launch-runbook.md`：新增 `## 8 · Svelte`，并更新该手册的 §0.1、§0.5、§1.1、§7。

### 7.5 文档同步

每个子阶段收尾时都要回写现状表述，清单如下，不在这里重复各处行号：

- **每个子阶段**：`progress.md` 置顶条目；`feature-matrix.md` 对应列；AGENTS §19 当前待办。
- **契约变更**（A0、A2）：契约版本号的全仓出处。
- **Java 收尾**（B5）：AGENTS §4 / §9 / §16 / §19、requirements §4.6 / §9 / §12 / §13、GLOSSARY、`launch-runbook.md` 的契约冒烟说明。
- **Svelte 上线**（M1）：这一处最重。中英文 README 各有三十多处、文档站约六十处枚举了「四个前端 / 五个应用 / 六端」，另有 Dependabot、PR 与 issue 模板的端复选框、`SECURITY.md`、`CONTRIBUTING.md`。其中文档站有一条测试断言演示站恰好 4 个，加 Svelte 必须同步改。按 AGENTS §13：现状表述更新，带日期的历史记录不回改。
- **文档站是手工镜像**，不读取 `docs/`，上面的每一处都要人工回写。

---

## 8. 风险与应对

| 风险 | 应对 |
| --- | --- |
| 契约自身的约束太弱，补 `required` 时容易改错 | 放到 A2 有了测试保护之后做；补强前先出缺口清单给你确认 |
| A0 对账发现的契约缺陷比预期的多 | 只阻塞需要改契约的部分；其余照常推进。改契约一律先报告 |
| A1 切换后暴露大量类型错误 | 这是预期内的返工，按契约逐个修正；发现契约与行为不符就停 |
| A2 要在 CI 里第一次把 Next、Nuxt 连同数据库起起来 | 这是基建里最重的一块，排在 A1 之后单独成段；起不来就先把套件跑在 Nest 上，Next、Nuxt 作为后续目标 |
| Java 必须逐条复刻 Nest 的业务规则，漏一条就是数据口径不一致 | 对照「Java 行为对齐清单」；用例清单从 Nest e2e 的业务场景改写而来；Java 不部署，问题只会在测试里暴露 |
| 本机隔离库与 CI 容器环境存在差异 | 阶段二已具备本地契约复验能力（§2.6）；本地迭代后仍须 CI 全绿，涉及写操作只用隔离测试库 |
| jOOQ 解析不了迁移里的部分索引、`jsonb`、`text[]` | B0 验证；回退是从数据库生成并把生成物入库 |
| OpenAPI Generator 对 Spring Boot 4 的适配 | B0 验证；回退是只生成模型、接口手写 |
| SvelteKit 3 很新，shadcn-svelte 的 CLI 与文档可能没跟上 | M0 的 13 项验证逐项给结论；解决不了就带着备选方案来报告 |
| 页面保活（多标签页）在 Svelte 里没有对应原语 | M0 先出结论；做不了就登记为已知差异，功能矩阵如实标注 |
| GUI 冒烟的偶发失败 | 用例保持很小、重试 1 次、附 trace；不达标就继续收敛 |
| 扩栈周期长，中途功能继续增长导致追赶面变大 | §10 第 20 项 |
| 一个阶段一个分支，周期长，可能与 `main` 产生漂移 | 阶段进行中 `main` 只可能有安全更新这类小改动（Dependabot 只做安全更新）；合入前同步 `main` 并重跑 CI；一次合入就是一个 squash 提交，回滚只需 revert 一次 |

---

## 9. 不在本次范围

- 部署 Java，或给它配线上地址、域名。
- 收敛 Next、Nuxt 与 Nest 之间的现存差异（§2.2）；本计划只在测试里登记它们。
- 迁移或替换 Nuxt 的 `contract-diff`；迁移 Nest e2e 的白盒用例。
- 首轮建议里的其它方向：数据权限、认证深度、实时通知、跨栈对比文章、量化对比页、脚手架分发。
- 为 Svelte 重写 `react-okr-tree`、`vue3-okr-tree`（§10 第 25 项）；`theme-switch-animation` 已于 0.8.0 提供 Svelte 适配并接入，无需重写。

---

## 10. 需要你处理或确认的事项

分四类，另附一节顺带发现的存量问题。**10.2 的各项已于 2026-12-13 确认按推荐值执行**，之后要改的直接点编号。10.1 里有几项已经处理，保留编号是为了文内引用不断。

### 10.1 开工与合入

| # | 事项 | 状态 | 说明 |
| --- | --- | --- | --- |
| 1 | 确认本计划与推进流程 | 已确认（2026-12-13） | 三个阶段的顺序，以及「每阶段验收通过后合入 `main`、再进下一阶段」的节奏，见 §3.1 |
| 2 | 两轮文档改动怎么提交 | 已定 | 不单独合入，作为阶段一分支 `feat/contract-foundation` 的第一批提交，拆四个：扩栈决策落地（`AGENTS.md`、GLOSSARY、requirements、ui-spec、feature-matrix、progress、`docs/adr/`、`docs/archive/plan-java-svelte.md`、`docs/shadcn-svelte-guide.md`、`apps/nest/docs/database-design.md`）；对外文档的口径同步（中英文 README、`apps/nest` / `apps/nuxt` / `apps/website` 的 README、文档站的组件与内容，含功能矩阵 30/30、契约版本号、ORM 口径与两端规划说明）；两处存量更正（`docs/routing.md`、`docs/launch-runbook.md`）；安装 Svelte 相关 skills（`skills-lock.json` 与 `.agents/skills/` 下三个目录） |
| 3 | **装 JDK** | 已处理（2026-12-14） | Temurin 25.0.5.1 LTS 免安装版（清华镜像下载）解压至 `E:\tools\jdk-25`，使用时显式设 `JAVA_HOME`，不改系统 PATH；Maven 未装，Wrapper 钉 3.9.16；本机镜像在用户级 `~/.m2/settings.xml`（不入仓库，CI 不受影响） |

合入 `main` 由谁操作，每次合入前确认：合入前我会把验收清单发给你并等确认，合并由你在 GitHub 上操作，或你明确授权我用 `gh` 合并。

### 10.2 选型与约定（已确认按推荐值）

| # | 事项 | 推荐 | 备选 | 理由 | 什么时候要定 |
| --- | --- | --- | --- | --- | --- |
| 4 | Java 构建工具 | Maven，用 Wrapper 固定 3.9.16 | Gradle | Wrapper 让本机与 CI 都不需要预装；仓库里没有 Gradle 的先例 | B0 |
| 5 | JDK 版本 | 25 LTS | 21 LTS | 当前最新的 LTS；Spring Boot 4.2 官方兼容到 27 | B0 |
| 6 | Java 的认证与鉴权 | Spring Security（无状态配置，JWT 资源服务器加方法级鉴权） | 最小依赖：jjwt 加自写过滤器与拦截器 | 项目的前提是「各栈按自己的惯例实现」，Spring Security 是 Spring 生态的惯例。代价是 401 / 403 的响应体、跨域、安全响应头都要显式配成与 Nest 一致，验证量略大 | B0 |
| 7 | Java 的包名与 groupId | `cc.betteradmin`，构件名 `better-admin-java` | `com.baiwumm` | 与项目域名 `better-admin.cc` 对应 | B0 |
| 8 | `POST /account/avatar` 的成功状态码 | 改 Nest：加一行让它返回 200，与契约、Next、Nuxt 一致 | 改契约为 201，再让 Next、Nuxt 也返回 201 | Nest 是三个实现里唯一的例外。改动会让 Nest 重新部署一次；A0 里核实前端确实不依赖 201 | A0 |
| 9 | 契约补元数据 | 做：补 76 个 `operationId`、外提 5–8 个内联结构、`User.tags` 补 `nullable`，版本升到 v1.14.7 | 不补，类型别名改走 `paths` 下的内联路径 | 纯元数据，不改线上行为；不补的话别名层可读性差，Java 的生成接口方法名也不稳定 | A0 |
| 10 | 契约补强（补 `required`、登记错误码） | 在 A2 出缺口清单后做，升一个小版本 | 不做，测试放宽为「键存在即可」 | 不补强的话，「契约一致性」只能验到很浅；但改动面大，要在有测试保护后做 | A2 的检查点 |
| 11 | Java 表映射的生成输入 | 先试从 Nest 的迁移 SQL 生成；不行就从数据库生成并把生成物入库 | 只从数据库生成、不入库 | 前者本机零依赖；后者会让本机构建离不开数据库 | B0 |
| 12 | Java 集成测试在哪跑 | CI 保留完整门禁；本机可用已搭建的隔离 PostgreSQL 复验（2026-12-15 现状） | 本机 Docker 方案仍未采用 | 初始按仅 CI 规划；阶段二已用 `.zcode/pg/` 复跑契约与差异检查，见 progress 阶段二验收记录 | 阶段二已完成 |
| 13 | Infisical 的 `/java` 路径与数据库端口 | 新建 `/java` 放 `DATABASE_URL` 等独有键；端口用 5432 | 6543 | JDBC 默认使用预编译语句，与 Next / Nuxt 用 5432 的理由相同；B0 实测确认 | B1 |
| 14 | 契约测试与 GUI 冒烟放哪 | 新建顶层目录 `tests/`，独立 pnpm 项目，下设 `contract/` 与 `e2e/` | 挂在 `apps/nest` 下 | 跨端的测试资产不属于任何一个应用，而且需要自己的依赖。新目录会改 AGENTS §3 的目录树，A2 开工时同步更新 | A2 |
| 15 | 新增依赖 | openapi-typescript（四个前端各一份开发依赖）、@playwright/test、契约加载与 Schema 校验库（A2 开工时定）、Vitest 4（`tests/` 项目用） | — | 都没有现成替代：仓库里没有任何契约生成、Schema 校验或浏览器自动化的能力 | 各自阶段开工时登记评审 |
| 16 | GUI 冒烟的目标环境与元素定位 | CI 本地全栈随每次 PR 跑；线上演示站做成手动触发，不默认开定时；定位用角色加可访问名称 | 每次都对线上跑；或先给四个前端加 `data-testid` | 对线上跑会反复登录演示账号，产生会话与日志记录；加 testid 要动四个前端的页面代码 | A3 |
| 17 | 契约测试遇到现存的实现差异 | 以 Nest 为准，套件里显式登记为豁免；要不要收敛 Next / Nuxt 另立决策 | 顺手改 Next / Nuxt 去对齐 Nest | 现在已知 4 条已登记差异加 4 项 Nest 独有能力（§2.2）。改它们属于线上行为变更，应该单独评估 | A2 |
| 18 | Svelte 公开环境变量的命名 | 不带前缀：`API_BASE_URL`、`APP_NAME`、`APP_DESC`、`DOCS_URL`、`BLOG_URL`；在 AGENTS §9 登记这一例外 | 沿用 `VITE_*` 以保持各端模板同名 | SvelteKit 3 没有前缀机制，`VITE_` 在这里没有含义；它改动了 AGENTS §9 的规则，M0 开工时在那里登记这一例外 | M0 |
| 19 | Svelte 本地开发端口 | 5175 | — | 5173 是 React、5174 是 Vue，都开了 `strictPort` | M0 |
| 20 | 扩栈期间的新功能 | Java 契约全绿之前，新功能只登记不动手；之后放开，Svelte 侧靠功能矩阵追踪 | 全程不冻结 | Java 收尾前每加一个接口，完成线就后移一点 | 已确认，即日生效 |
| 21 | Svelte 部署平台与上线时点 | EdgeOne Makers（与 React / Vue 相同）；2026-12-16 口径修订为 M0–M4 全部完成后一次上线（取代 M1 完成即上线） | 等 M3 再上线 | 纯静态 SPA，与 React / Vue 同一形态；早上线可以早点拿到真实环境的反馈 | 已按 2026-12-16 口径修订；2026-12-18 验收通过、合入 `main` 并首次上线完成 |

### 10.3 上线时才需要你操作（阶段三全部完成并合入 `main` 后）

| # | 操作 | 在哪 |
| --- | --- | --- |
| 22 | `CORS_ORIGINS` 追加 `https://svelte.better-admin.cc` | Render |
| 23 | 新建项目并关联 `svelte-release` 分支、配 API 地址环境变量 | EdgeOne 控制台 |
| 24 | 加 `svelte` 的 CNAME 记录 | DNSPod |

> 以上平台操作已于 2026-12-18 全部完成；`svelte-release` 已由 `deploy-svelte.yml` 在合入 `main` 时自动初始化（与 React / Vue 的 release 分支同模式），并已绑定 EdgeOne 生产环境。

### 10.4 可以晚些定

| # | 事项 | 说明 | 什么时候要定 |
| --- | --- | --- | --- |
| 25 | Playground 演示场在 Svelte 端怎么办 | `react-okr-tree`、`vue3-okr-tree` 没有 Svelte 版；`theme-switch-animation` 已于 0.8.0 提供 `theme-switch-animation/svelte` 适配。**2026-12-17 用户确认方案 B**：Svelte 实现 10 路由——先接入 8 页（新增 `motion@13.2.0`、`prismjs@1.30.0`、dev `@types/prismjs@1.26.6`，其余复用既有 `@number-flow/svelte`），2026-12-18 接入 `theme-switch-animation@0.8.0` 成为第 9 页；仅 `react-okr-tree` 保留菜单与路径并展示「当前插件 react-okr-tree 不支持 Svelte」提示（文案走 Svelte 本地常量，不改语言包 JSON）；上线后 Playground 行转 ✅ 并保留 `react-okr-tree` 跳过备注 | M4 之前（已完成） |
| 26 | Svelte 的表单库与暗色模式切换器 | 候选是 `sveltekit-superforms` 与 `mode-watcher`，M0 实测后定稿并登记 requirements §7.3 | M0 |
| 27 | Java 是否也提供接口文档页 | 可以用 springdoc 静态托管同一份契约文件（不从注解生成，避免出现第二份契约）。默认不做 | B5 之前（阶段二 B5 按默认不做，未接入） |

### 10.5 顺带发现、未处理的存量问题

这些与扩栈无关，我没有动，列出供你决定。前两条都在 `apps/nest` 目录内，改动一旦推送会触发线上自动部署，所以尤其不适合顺手改：

- `apps/nest/.env.example` 第 77 行的注释列了五个本地端口，`main.ts` 的内置白名单实际是六个（多一个 3100）。可以留到给 Svelte 加本地端口时一并改。
- `apps/nest/README.md` 说 `JWT_REFRESH_SECRET` 缺失会导致启动失败，与代码不符（代码是留空回退 `JWT_SECRET`）。
- `launch-runbook.md` §2.6 的 6 项 EdgeOne 迁移复验仍是未勾选，而归档的迁移手册写的是「Phase 5 验收全绿」，两边没对齐。
- `/exception/*` 三个菜单在 Nest 的 seed 与迁移脚本里都找不到来源，可能是线上库的手工数据。新环境（CI、本地）里不会有这三个菜单，Svelte 的异常页只能对着线上验证。
- `docs/code-review-backlog.md` 里写 Nest e2e「31 用例」，现在是 71 个。

---

## 11. 变更记录

| 日期 | 版本 | 说明 |
| --- | --- | --- |
| 2026-12-13 | v0.1 | 初版草案，提交用户确认。依据同日的规则落地（ADR 0006 / 0007、AGENTS §22）与四项确认（Svelte 默认连 NestJS、Java 只交付代码、域名、三项基建获准） |
| 2026-12-13 | v0.2 | 并入四路只读调研的结论：契约的约束强度与错误码缺口、现存的实现差异（4 条已登记、4 项 Nest 独有）、头像上传状态码不一致、`tokenVersion` 为幽灵字段。据此调整：Java 的子阶段由 4 个改为 5 个并把公告单独成段，新增「Java 行为对齐清单」；A0 范围收窄，契约补强移到 A2 的检查点；jOOQ 生成输入改为「先试迁移 SQL，回退时生成物入库」 |
| 2026-12-13 | v0.3 | 用户确认推进流程并写入：不在 `main` 上开发，三个阶段各在一个分支上完成、验收后合入 `main` 再进下一阶段（新增 §3.1，子阶段顺序改为 §3.2）；Svelte 分两次合入；两轮文档改动并入阶段一分支；阶段内部不再逐段停下，只保留 A2 清单一处中途确认。§10.2 的选型确认按推荐值执行；§10.1 由「开工前必须处理」改为「开工与合入」并记录各项状态 |
| 2026-12-13 | v0.4 | 阶段一（契约基建）完成并通过验收：文首状态与 §0 的开工/待确认表述改为「已完成、等合入」；契约补到 **v1.14.10**（验收补强：共享 404 组件的五条命名示例、六个列表接口的 `sort`/`order` 说明与默认值）；A3 的 GUI 冒烟把主题切换从「尽力而为」改为硬断言（Ctrl+K 命令面板，跨四端一致），用例不再依赖写死的演示管理员显示名，线上只读冒烟 2026-12-13 首次实跑四端全绿 |
| 2026-12-13 | v0.5 | 阶段一已合入 `main`（`b1687468`）：文首状态改为「阶段一已合入、阶段二待开工」；`main` 上 CI 31/31、`e2e-prod-smoke` 以 `workflow_dispatch` 触发四端全绿、Nest / 四前端 / 文档站部署验证通过（细节见 progress.md 置顶条目） |
| 2026-12-14 | v0.6 | **B0 六项验证完成（`feat/java-backend` 分支，全绿零回退）**：JDK 25.0.5.1 就位；Spring Boot 4.2.0 骨架构建通过；jOOQ 走 DDLDatabase + antrun 转译（H2 把 text 当 clob、`"public".` 与 `PUBLIC` 大小写、无 jsonb 是真正的坑，部分唯一索引反而不是；坑见 mechanisms §57）；openapi-generator 7.28.0 适配 Boot 4 正常（77/77 接口）；与 Nest 令牌 / bcrypt 双向互认全绿（方向 1 固化为 `TokenInteropTest`）；CI 加 `java` job 接入 `gate.needs`（契约断言留 B1）。§0 / §2.6 / §10.1 第 3 项同步现状 |
| 2026-12-15 | v0.7 | **B1–B5 全部完成（`feat/java-backend` 分支，PR #39 草稿等验收合入）**：77/77 契约操作全绿（`tests/contract` 全量 8 文件 / 54 用例 + `zz-coverage` 覆盖报告 0 未覆盖）；Maven `verify` 单测 8/8；与 Nest 令牌 / bcrypt 互认；CI `java` job 接入 TLS PG 16 与全量契约；仓库接入（`.env.example` / README / `check-env.mjs` / `sync-versions.mjs` 支持 pom.xml / Dependabot maven）与文档现状同步；文首状态、§5 B1–B5 验收记录、§10.4 第 27 项、feature-matrix Java API 列 100%；新结论 mechanisms §58 |
| 2026-12-15 | v0.8 | **阶段二验收后修复契约套件未覆盖的行为差异**（按验收修复清单，只改 `apps/java` 与文档）：CORS/安全头/审计日志/路由宽松/限流/请求体上限/标量校验、6 个 PUT presence、校验缺口、`token_version` 数值比较、个人链接前缀校验前剥离、`updated_at` 全覆盖；`mvnw verify` 18 单测、`run-contract.sh` 8 文件 / 54 用例仍全绿、`diff-check.sh` 两端不一致 0 个；结论沉淀 mechanisms §58 与 progress 置顶条目（Nest 缺陷不复刻清单已登记） |
| 2026-12-15 | v0.9 | **验收复验补修两项残留差异**：① Jackson 严格化不再误杀 Integer/Float 的数字字符串（Nest `@Type(() => Number)` 接受 `sort:"5"` / `""`）；② 无令牌访问未匹配路由返回 404 并写 error 日志（不再 401）；`mvnw verify` 18 单测、契约套件 8/54、`diff-check.sh` 追加 4 项检查后两端不一致 0 个；临时验收修复文档已按约定删除 |
| 2026-12-15 | v0.10 | 同步阶段二已验收并合入 `main@cf709793`；§3.1 / §3.2 标明各阶段完成情况。按用户再次明确的安排，Svelte 分 M0 + M1 首次上线、M2–M4 第二次上线；上半阶段沿用实际分支 `feat/svelte-frontend`，区分合入前验收与合入后线上验证，首发文档回归 M1；执行文档同步修订。仅改文档，Svelte 编码未开始 |
| 2026-12-15 | v0.11 | 文档漂移修正：§2.6 本机环境快照更新为 Node v22.23.4（满足 kit >=22.17）、Python 3.13.14（pip 可用、Pillow 未装）、Chrome / Edge 已确认；§0 / §7.1 / §7.3 / §7.4 / §10.3 同步 CI 现状（app 26 个组合、`contract` / `e2e-smoke` / `java` 已接入；Svelte 增 6 个组合至 32 并接入 e2e 与线上冒烟目标）、内置白名单同步补 Svelte 线上域名与 `svelte-release` 初始化说明；执行文档、feature-matrix、GLOSSARY、launch-runbook 同步。仅改文档，Svelte 编码未开始 |
| 2026-12-15 | v0.12 | **阶段三（上）M0 + M1 完成实现与本地自检**：M0 11/11、M1-1～M1-12 完成（认证 / 演示模式 / 我的账户 / DataTable + 列表层 / 用户 / 角色 / 权限 / 菜单 / 字典 / 日志 / GUI 冒烟 / 首发文档），M1-13 待用户验收授权、平台操作与首次上线；Svelte 六门禁全绿、本地 GUI 冒烟通过、文档站与全仓首发口径同步；功能矩阵 Svelte 列 14 行 🔧；文首 / §0 / §3.1 / §3.2 / §6 状态同步 |
| 2026-12-16 | v0.13 | **阶段三（上）验收与修复完成；交付口径改为一次验收 / 合入 / 上线**：按验收报告修复 P1（外链菜单点击、用户列表排序、错误页未登录守卫）与对齐差异（表单弹窗禁用 ESC/遮罩关闭、头像裁剪边界钳制与滚轮/双指缩放、GitHub 侧栏外链、确认弹窗文案去重、任意 lucide 图标动态加载、表单数据源按打开时拉取、侧栏折叠浮层子菜单与 defaultOpen、嵌套 main 地标、表格列宽换行、进度条 200ms 延迟、`/auth/me` 快照同步、Prettier 格式化）及小项；文档修正 README / feature-matrix 进度与计数；口径改为阶段三（上）+（下）在同一分支全部完成后一次验收、一次合入 `main`、一次部署上线（取代两次验收 / 合入 / 上线）；阶段三（下）未开始，待用户指令 |
| 2026-12-17 | v0.15 | **Svelte 阶段三补收尾完成**：两处键盘排序对齐 React（标签栏空格 / 回车拾起、方向键移动、空格 / 回车放下、Esc 取消还原且不关闭列设置 Popover；列设置新增把手键盘排序）；Playground 10 路由（8 页演示 + 2 页不支持提示，保留菜单与路径，不改语言包）；按方案 B 新增 `motion@13.2.0` + `prismjs@1.30.0` + dev `@types/prismjs@1.26.6`；功能矩阵 Playground 行转 🔧、30 项口径、单测 23 文件 163 用例；本地七门禁、svelte-autofixer（40 文件 issues 0）与 GUI / Playwright 冒烟通过（10 路由、列设置 / 标签栏键盘排序、中英切换、无 console / page error）；文档全仓同步 |
| 2026-12-18 | v0.16 | **Svelte Playground 接入 theme-switch-animation 0.8.0**：新增通用依赖 `theme-switch-animation@0.8.0`（精确锁版，`pnpm-workspace.yaml` 发布不足 24h 临时放行），使用 `theme-switch-animation/svelte` 适配将 `/playground/theme-switch-animation` 改为真实演示页（受控接入 `designTheme` store，options 用稳定 getter 对象懒读），页面结构 / 交互对齐 React / Vue（15 类动画、5 类 `reverse`），不新增语言包 key；`app.css` 增 `html[data-theme-demo-vt] [data-vt-name]` 摘名规则；Playground 口径改为 9 页演示 + 1 页不支持提示（仅 `react-okr-tree`）；§3 / §6 / §9 / §10 #25 与文档站同步；`check` / ESLint / `format:check` / `check-locales` / `test` 23 文件 163 用例 / `svelte-autofixer` / `build` 与 Playwright 冒烟通过；M4-4/M4-5 仍待用户授权 |
| 2026-12-16 | v0.14 | **阶段三（下）M2–M4 完成与第二阶段验收修复**：M2 组织中心 8 项 + Dashboard（10/10）、M3 偏好 / 多标签保活 / 列设置 / 命令面板 / 路由过渡（6/6）、M4-1 演示场 ⬜ / M4-2 文档与全仓现状复核 / M4-3 上线配置核对完成；按验收报告修复 P0/P1（多标签 effect 自循环、命令面板搜索与 onSelect、公告编辑串数据、KeepAlive glob 与 QueryClient 上下文、公告详情名单竞态、我的公告搜索清空、通讯录 URL 竞态、Dashboard Tooltip、主题属性避开 Unovis 暗色选择器、组织排序校验、图谱节点裁切、移动端搜索、标签栏滚轮、登出清理状态）并补 command-model 单测（19 文件 152 用例）；文档口径统一为 M0–M4 实现与收尾完成、29 项可适用功能 🔧 待 M4-4 合入 / 上线转 ✅ |
| 2026-12-18 | v0.17 | **阶段三 Svelte 合入并首次上线，全部阶段完成归档**：PR #40 squash 合入 `main`（`f6cebf21`），`svelte-release` 由 `deploy-svelte.yml` 自动初始化；首次上线修复两处部署问题（EdgeOne `nodeVersion` 22.21.1 → 24.18.0 解决 `jsdom@30` engines 触发的 `ERR_PNPM_UNSUPPORTED_ENGINE`；SPA fallback / rewrite destination `/200.html` → `/index.html` 修复白屏）；`launch-runbook.md` §8.3 冒烟通过、五端 `e2e-prod-smoke` 5 passed；功能矩阵 Svelte 30 项 ✅（Playground 保留跳过备注）；本计划与 `svelte-dev-plan.md` 移入 `docs/archive/` |
