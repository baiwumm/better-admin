# better-admin 域名迁移手册：baiwumm.com 子域 → better-admin.cc

> **状态**：执行中——代码与配置（PR #35，CI 全绿）、全部平台绑定与 DNS 记录均已完成且线上验证通过（2026-12-13，详见 §5）；旧域名绑定与 DNS 记录已全部删除。待办只剩：UptimeRobot 探活 URL 改新域（用户执行）→ 过合入闸门 → 用户合入 → Phase 5 验收 ｜ **版本**：v2（2026-12-12 审计修订；2026-12-13 按用户拍板去掉 7 天回滚窗口）｜ **性质**：一次性专项手册，收官后按 AGENTS.md §13 归档至 `docs/archive/`
> 基线：commit `6cb8b649`（v1.2.3），六端门禁全绿。v2 依据：DNS 实测、代码逐条复核、[EdgeOne edgeone.json 文档](https://pages.edgeone.ai/document/edgeone-json)、[Render Monorepo Support](https://render.com/docs/monorepo-support)、Render 控制台截图。

## 0 · 决策与执行口径

#1–#15 为用户拍板；#16–#20 为审计修订后的执行口径（用户 2026-12-12 授权按审计结论修订手册）。

| # | 项 | 结论 |
| --- | --- | --- |
| 1 | API 子域 | `api.better-admin.cc`（弃用 nest. 前缀） |
| 2 | DNS 托管 | 腾讯云 DNSPod（better-admin.cc 整 zone） |
| 3 | 备案号 | ICP：`粤ICP备2023007649号-6`；公安备案未批复 → 页脚隐藏（默认值改空串），批下来再填 |
| 4 | seed 演示邮箱 | `admin@baiwumm.com` → `admin@better-admin.cc` |
| 5 | 切换节奏 | **直接切**，不做旧→新 301 链。原计划保留 7 天回滚窗口；**2026-12-13 用户拍板不留窗口**：旧域名绑定与 DNS 记录当天全部删除（§3、§7） |
| 6 | okr-tree 独立站 | 不纳入，保持现状 |
| 7 | react / vue 托管 | 迁 **EdgeOne Makers**（next / nuxt 留 Vercel：postgres.js TCP 直连，EdgeOne 函数运行时跑不了） |
| 8 | API 连接方式 | **浏览器直连 + Nest CORS 白名单**；EdgeOne `rewrites` 不支持外部 URL，同源代理需 Functions 转发代码，不做 |
| 9 | 按目录触发部署 | 照搬 token-usage 的 release 分支机制（EdgeOne 生产环境自动部署锁死 ON，用 watched 分支实现路径过滤） |
| 10 | 文档站主域 | `www.better-admin.cc` 为主站，裸域 `better-admin.cc` 经 EdgeOne `redirects` 301 到 www（margin 同款） |
| 11 | website 部署触发 | 同 react / vue 配 release 分支机制（`website-release` + paths 过滤 workflow） |
| 12 | 推送策略 | **全程特性分支开发，全部迁移任务就绪后一次性合入 main**（§2.0 执行模型） |
| 13 | chip 文案 | 四端 `auth.brand.chip.deploy` 统一改「云端部署 / Cloud Deployment」（§2.4.1 方案 a） |
| 14 | PR 合入方式 | **用户亲自点合入**；我建好 PR 并确认 CI 全绿后停手 |
| 15 | Vercel Analytics 历史数据 | 不导出，随 react / vue 的 Vercel 项目一并删除 |
| 16 | 线上演示邮箱修正方式 | 一次性幂等迁移脚本（沿 `apps/nest/scripts/migrate-*.ts` 惯例）——按推荐方案采用，用户未另行指定 |
| 17 | CORS 写法 | 代码与 Render `CORS_ORIGINS` 均直接配**终态两新域**（2026-12-13 用户已配，未走四域过渡——旧域名同日删除后无过渡必要） |
| 18 | 现状文档 | 与代码同一个 PR 合入；Phase 6 只留事后记录 |
| 19 | 旧 Vercel react / vue 项目 | **已删除**（2026-12-13，原方案为断开 Git 冻结 7 天）。回滚改走平台版本回滚，见 §8 |
| 20 | Nest 部署触发 | 沿用 Render Root Directory 机制，无需新增配置（2026-12-12 控制台截图核实） |

## 1 · 域名与平台映射

| 端 | 旧域名（旧平台） | 新域名（新平台） | 按目录触发部署（迁移后） |
| --- | --- | --- | --- |
| website 文档站 | `better-admin.baiwumm.com`（EdgeOne） | `www.better-admin.cc`（EdgeOne），裸域 301 到 www | `website-release` 分支 + `deploy-website.yml`（新增） |
| React | `react.baiwumm.com`（Vercel） | `react.better-admin.cc`（EdgeOne） | `react-release` 分支 + `deploy-react.yml`（新增） |
| Vue | `vue.baiwumm.com`（Vercel） | `vue.better-admin.cc`（EdgeOne） | `vue-release` 分支 + `deploy-vue.yml`（新增） |
| Next.js | `next.baiwumm.com`（Vercel） | `next.better-admin.cc`（Vercel） | 既有 `vercel.json` 的 `ignoreCommand`，不变 |
| Nuxt | `nuxt.baiwumm.com`（Vercel） | `nuxt.better-admin.cc`（Vercel） | 同上 |
| NestJS API | `nest.baiwumm.com`（Render） | `api.better-admin.cc`（Render） | 既有 Root Directory `apps/nest`，不变 |

**DNS 现状（2026-12-12 实测）**：两个 zone 都在腾讯云 DNSPod——`baiwumm.com` 的 SOA 主 NS 为 `folk.dnspod.net`（三个公共解析器一致），`better-admin.cc` 同为 DNSPod 的 NS；旧记录是明文 CNAME。AGENTS.md §17「域名仍在 Cloudflare DNS / 灰云」是存量漂移，随本 PR 修正（§2.9）。

**三套部署触发机制的依据**：

- EdgeOne（website / react / vue）：生产环境自动部署无法关闭，故用 workflow 把 main 镜像到各自的 release 分支，只有对应目录变化才推送该分支（token-usage 同款）。
- Vercel（next / nuxt）：`vercel.json` 的 `ignoreCommand: git diff --quiet HEAD^ HEAD -- .`（runbook §0.1）。仓库只允许 squash 合入（merge commit 与 rebase 均已关闭，2026-12-12 API 核实），`HEAD^` 即上一个 main，比较可靠。
- Render（nest）：[官方文档](https://render.com/docs/monorepo-support)——设了 Root Directory 的服务，只有该目录下文件变更才触发自动部署。控制台截图核实 Root Directory = `apps/nest`、Build Filters 为空（用不上）、Branch = `main`。

不变项（作者个人资产与独立项目，**不动**）：`www.baiwumm.com`（blogUrl）、`github.com/baiwumm`、X `@baiwumm`、登录页版权署名、profile-links 占位符、i18n「示例：baiwumm.com」校验文案、`api-types.ts` 注释示例、`react-okr-tree` / `vue3-okr-tree` / `theme-switch-animation.baiwumm.com` 三个独立项目站、`.github` 仓库链接、Render 的 Git Credentials 邮箱（GitHub 账号身份，与项目域名无关）。

## 2 · Phase 1 代码、配置与现状文档（全部在 PR 内）

> 原则：契约先行（§6）；提交信息按 §10 与 `ai-commit-trailer` skill，按主题拆分提交。
> URL 替换口径：`nest.baiwumm.com/api` → `https://api.better-admin.cc/api`；`better-admin.baiwumm.com` → `https://www.better-admin.cc`；`react` / `vue` / `next` / `nuxt.baiwumm.com` → 同名 `.better-admin.cc`。`www.baiwumm.com` 不在任何替换规则内。

### 2.0 · 执行模型（决策 #12、#18、#19）

```text
feat/domain-migration 分支开发（代码 + 配置 + CI + 现状文档；可随时 push 分支备份）
  ↓ push 分支：不触发生产部署（Vercel 会照常为分支 / PR 生成预览部署，现状行为，无害）
开 PR → main（ci.yml 的 pull_request 全矩阵验证）
  ↓ 并行推进 Phase 2 DNS + Phase 3 平台绑定 + Phase 4 环境变量
    （控制台 / DNS 操作，不依赖新代码；新域名此时上线的是旧代码构建，仅用于预检）
逐项过「合入闸门」（§5）
  ↓ 全部就绪
合入 PR（唯一一次 push main；用户亲自点合入）
  → nest：Render 检测到 apps/nest/** 变更，自动部署
  → next / nuxt：Vercel ignoreCommand 命中 apps/next、apps/nuxt，自动部署
  → react / vue / website：三个 deploy workflow force-push 各自 release 分支 → EdgeOne 构建
Phase 5 验收 → Phase 6 事后记录与清理
```

- 中间态禁止 push main：Phase 1 改了 docsUrl、CORS、`edgeone.json` 等，提前 push 会让仍关联 main 的平台部署半成品。
- 本手册当前未入库（untracked），随分支首个提交一并纳入。
- **提交信息自检注意**：`ai-commit-trailer` 的 `normalize.mjs` 在本机（Windows）因入口守卫不成立而**不做任何校验、静默 exit 0**，不能把 0 当作通过；改用其导出的 `loadRegistry` / `checkMessage` 直接校验（封装在 `.git/trailer-check.mjs`，不入库，重新 clone 后需重建）。本会话身份：`Co-authored-by: ZCode <noreply@zcode.ai>` + `Assisted-by: ZCode:<当前模型名>`。

### 2.1 · 契约与 API

- [x] `apps/nest/openapi/openapi.yaml:229` — `servers` url → `https://api.better-admin.cc/api`
- [x] 契约版本按 §9 惯例跟进：`openapi.yaml:226` `info.version` 1.14.5 → **1.14.6**，并在 `info.description` 的版本注记末尾补 v1.14.6 一段；`apps/nest/src/main.ts:71` `setVersion('1.14.6')`（注释要求与 info.version 同步）；`apps/nest/docs/openapi-design.md` §9 追加一行（文档版本 v1.5，2026-12-12）
- [x] `apps/nest/src/main.ts:48-49` — CORS 内置白名单 → **终态两新域** `https://react.better-admin.cc` / `https://vue.better-admin.cc`（localhost 五端口保留）
- [x] `apps/nest/.env.example:77`（注释）与 `:80` — 同步为两新域

> **为什么代码只写终态**：`CORS_ORIGINS` 一旦设置就整体替换内置列表（`main.ts:39-50`），生产实际生效的是 Render 上的环境变量。原计划过渡期在 Render 配四域并列；实际执行中用户于 2026-12-13 直接删除旧域名并配置终态两域（决策 #17），未走过渡。

### 2.2 · 各端 env

- [x] `apps/react/src/lib/env.ts:39`、`apps/vue/src/lib/env.ts:39`、`apps/next/src/lib/env.ts:40`、`apps/nuxt/app/lib/env.ts:47`、`apps/nuxt/nuxt.config.ts:121` — `docsUrl` 默认值 → `https://www.better-admin.cc`（`blogUrl` 不动）
- [x] `apps/next/.env.example:44`、`apps/nuxt/.env.example:52`、`apps/vue/.env.example:8`、`apps/react/.env.example:9` — `*_DOCS_URL` 改新域（紧邻的 `*_BLOG_URL` 行不动）
- [x] `apps/vue/.env.example:6` — `VITE_API_BASE_URL` 的生产示例值改新 api 域（react 的 `.env.example:6` 是 localhost，不动）
- [x] `apps/website/.env.example:4` — 缺省站点地址口径改 www 新域

> react 与 vue 的 `apiBaseUrl` 代码默认值都是 `http://localhost:3000/api`（各自 `env.ts:31`）。两端上 EdgeOne 都必须显式配 `VITE_API_BASE_URL`（§5）。

### 2.3 · website 端

- [x] `apps/website/lib/site.ts:23` — `NEXT_PUBLIC_SITE_URL` 缺省 → `https://www.better-admin.cc`
- [x] `apps/website/lib/site.ts:54-55` — `icp` 默认 → `粤ICP备2023007649号-6`；`police` 默认 → 空串（`footer.tsx` 的 `BEIAN.police && POLICE_CODE` 判断已能隐藏，批复后再填）
- [x] `apps/website/components/landing/navbar.tsx:15`、`hero.tsx:43` — `DEMO_URL` → `https://react.better-admin.cc`
- [x] `apps/website/components/landing/footer.tsx:20-23` — 四端链接改新域
- [x] `apps/website/components/landing/stacks.tsx:22,30,38,46,55` — 四端链接 + 接口文档链接（55 行 → `https://api.better-admin.cc/docs`）
- [x] `apps/website/public/llms.txt` — 18 处产品链接（第 7–19、23–27 行）改新域
- [x] `apps/website/app/__tests__/robots.test.ts:24` — 断言值改 `https://www.better-admin.cc/sitemap.xml`（`site.test.ts` 无域名断言，不用改；其「演示站不含本站 hostname」断言在 www 主站下成立）
- [x] 新增 `apps/website/edgeone.json`（§2.5；2026-12-13 按控制台现值补齐）

### 2.4 · react / vue 端：EdgeOne 配置与 Vercel 残留清除

- [x] 新增 `apps/react/edgeone.json`、`apps/vue/edgeone.json`（§2.5）

Vercel 残留清除（用户 2026-12-12 确认删除；`.vercel` 目录经查不存在）：

| # | 文件 | 操作 |
| --- | --- | --- |
| 1 | `apps/react/vercel.json` | 整文件删除（SPA 回退由 `edgeone.json` 接管） |
| 2 | `apps/vue/vercel.json` | 同上 |
| 3 | `apps/react/package.json:54` | 删依赖 `@vercel/analytics: 2.0.1` |
| 4 | `apps/vue/package.json:55` | 同上 |
| 5 | `apps/vue/pnpm-workspace.yaml:20-26` | 只删 `peerDependencyRules.allowedVersions` 的 `'@vercel/analytics>vue-router': '^5'` 及其注释；**上方 `overrides` 是 Dependabot 安全修复，保留**；两端 `pnpm install` 重锁 lockfile |
| 6 | `apps/react/src/routes/__root.tsx:13,39-41` | 删 `import { Analytics }`、注释与 `<Analytics />` |
| 7 | `apps/vue/src/App.vue:5,38-40` | 同上 |
| 8 | `apps/vue/src/__tests__/analytics-pageview.test.ts` | 整文件删除（1 个用例，135 → 134） |
| 9 | i18n 品牌文案（§2.4.1） | 四端 `auth.brand.chip.deploy` 统一改 |
| 10 | `apps/react/README.md:5,27`、`apps/vue/README.md:5,29` | 部署段改 EdgeOne 口径（Live demo 域名 + `edgeone.json` rewrites 说明，清除 `vercel.json` 引用） |

**next / nuxt 不动**（留 Vercel）：`vercel.json`（含 `ignoreCommand`）与 `@vercel/analytics` 全部保留。

#### 2.4.1 · i18n 品牌文案（决策 #13）

登录页品牌 chip 第四项四端均为「Vercel 部署 / Vercel Deployment」（`apps/react/src/routes/(auth)/route.tsx:18`）。语言包校验是值级一致（next `check-locales` 逐键比值，vue / nuxt 由 `sync-locales` 全量复制 react），只能四端统一。改 react（2 文件）与 next（2 文件）的 `auth.json` 为「云端部署 / Cloud Deployment」，vue / nuxt 由 `sync-locales` 自动拉平。

### 2.5 · `edgeone.json` 三件套

react / vue（`apps/react/edgeone.json`、`apps/vue/edgeone.json`）：

```json
{
  "nodeVersion": "22.21.1",
  "installCommand": "npx --yes pnpm@11.24.0 install --frozen-lockfile",
  "buildCommand": "npx --yes pnpm@11.24.0 build",
  "outputDirectory": "dist",
  "rewrites": [{ "source": "/*", "destination": "/index.html" }]
}
```

website（`apps/website/edgeone.json`）——构建字段**照抄控制台现值**（构建字段为 `22.21.1` + `npx --yes pnpm@11.24.0`，详见下；2026-12-13 曾照抄控制台现值 22.11.0 + 裸 pnpm，平台升级预装 pnpm 后该组合失效）：

```json
{
  "nodeVersion": "22.21.1",
  "installCommand": "pnpm install --frozen-lockfile",
  "buildCommand": "pnpm build",
  "outputDirectory": "out",
  "redirects": [{ "source": "$host", "destination": "$wwwhost", "statusCode": 301 }]
}
```

- 版本依据：三端 `packageManager` 均为 `pnpm@11.24.0`；CI 用 Node 22，故 react / vue 取 `22.21.1`（在[官方预装列表](https://pages.edgeone.ai/zh/document/build-guide)内；不在列表的版本会让构建在切换 Node 阶段直接失败——token-usage 写成 `22.19.0` 时踩过）。本地 24.4.1 不在列表内。
- **不要把任何一端的 Node 降到 `22.11.0`**：Tailwind v4 的 `@tailwindcss/node` 以 CJS `require()` 加载仅发布 ESM 的 `magic-string`，依赖 `require(esm)`——Node 22.12 起才默认开启。22.11.0 下需要给 `buildCommand` 加 `NODE_OPTIONS=--experimental-require-module`，否则构建报 `ERR_REQUIRE_ESM`（token-usage 实测），且低于 pnpm 11.24.0 的 engines 门槛（≥ 22.13）。三端统一 `22.21.1` 后这些坑都不存在。
- **安装与构建命令一律固定 pnpm 版本（`npx --yes pnpm@11.24.0 …`，三端统一）**：裸 `pnpm` 走平台预装版本，不受仓库控制——2026-12-13 平台升级预装 pnpm 后，website 的「裸 pnpm + Node 22.11.0」组合在安装阶段即失败（新 pnpm 的 engines 要求 Node ≥ 22.13；pnpm 11.24.0 同样要求 ≥ 22.13，见下条）。固定版本后不再随平台环境漂移。
- **三端 `nodeVersion` 统一 `22.21.1`**：pnpm 11.24.0 要求 Node ≥ 22.13，website 原值 22.11.0 已低于门槛（2026-12-13 两次构建失败）；22.21.1 在预装列表内且 ≥ 22.12，Tailwind v4 依赖的 `require(esm)` 默认开启，不触发 token-usage 那个坑。控制台的 Node 版本下拉仅供回显，`edgeone.json` 优先（react 构建日志证实）。
- `rewrites` 与 `redirects` 的语义已由官方文档确认：静态资源优先匹配、未命中才回退；`$host` / `$wwwhost` 仅自定义域名可用；输出目录相对于根目录。
- **文件位置（2026-12-13 实测）**：EdgeOne 从控制台设置的「根目录」读取 `edgeone.json`，即各端的 `apps/<端>/edgeone.json`，monorepo 子目录可用。官方文档只写「在项目根目录中创建」，没说清指仓库根还是根目录；实测证据见 §4。（「部分字段的合并规则」没有文档说明，三个文件都把构建字段写全，已规避。）
- 仓库根不放 `edgeone.json`：单个文件无法同时服务三个项目——构建字段不同，且 SPA 回退规则会吃掉 website 的 404 页。

### 2.6 · CI：release 分支触发部署

照 token-usage 的 `deploy-landing.yml` 模板（action 钉 SHA、`permissions: contents: write`、`concurrency` 且 `cancel-in-progress: false`）：

- [x] 新增 `.github/workflows/deploy-react.yml`：`push` 到 `main` 且 paths 含 `apps/react/**` → `git push --force origin HEAD:refs/heads/react-release`
- [x] 新增 `.github/workflows/deploy-vue.yml`：paths `apps/vue/**`，分支 `vue-release`
- [x] 新增 `.github/workflows/deploy-website.yml`：paths `apps/website/**`，分支 `website-release`
- 三端构建互不读对方目录（独立 lockfile、i18n 自含），paths 无需列共享文件。
- **三个 EdgeOne 项目的预览环境自动部署必须保持关闭**。预览环境关联「所有未分配给其他环境的 Git 分支」，即 `main`、`feat/*` 以及另外两个 release 分支都在它的范围里；一旦开启，合入时的 main push、每次强推 release 分支都会让另外两个项目各做一次无意义的预览构建。
- next / nuxt（Vercel `ignoreCommand`）与 nest（Render Root Directory）无需新增任何配置。

### 2.7 · seed 与线上演示邮箱

- [x] `apps/nest/src/db/seed.ts:115` — `admin@baiwumm.com` → `admin@better-admin.cc`
- [x] 新增 `apps/nest/scripts/migrate-admin-email.ts`（决策 #16）：幂等，`username='admin'` 且邮箱仍为旧值时更新；目标邮箱已被其他用户占用则中止报错。沿 `migrate-menus-add-*.ts` 的写法（`dotenv/config` + `db`），执行命令 `pnpm tsx scripts/migrate-admin-email.ts`。

> **为什么需要脚本**：seed 对 admin 用户用的是 `onConflictDoNothing()`（`seed.ts:120`），已有 admin 的库重跑会跳过，改 seed 只影响新建库（e2e 每次 rebuild，自动是新值）。演示模式的全局只读守卫又挡住了后台改邮箱的接口（契约 v1.10.0：非 GET 一律拦，白名单只有 login / refresh / logout / demo-login 等），所以线上这一行只能靠脚本或 SQL 修正。线上执行安排在 Phase 6。

- e2e / contract-diff 用 `CONTRACT_USER=admin`（用户名登录），不受影响；本地跑 e2e 需自备 `DATABASE_TEST_URL`，否则由 CI `nest-e2e` 把关。

### 2.8 · 元数据

- [x] 7 个 `package.json` 的 `homepage`：根与 website → `https://www.better-admin.cc`；react / vue / next / nuxt → 同名新域；nest → `https://api.better-admin.cc`

### 2.9 · 现状文档同步（决策 #18：与代码同一个 PR）

只改「现状」表述；带日期的记录一律不回改（§13）。

| 文件 | 改什么 |
| --- | --- |
| `AGENTS.md` §17 | 平台分工（react / vue → EdgeOne）、域名与 DNS 口径（DNSPod，删「CF DNS 灰云」句）、SPA 回退真源改 `edgeone.json`、补三套部署触发机制说明（否则以后看到 `react-release` 会不知其用途）、`ignoreCommand` 只剩 next / nuxt |
| `AGENTS.md` §19 | 「现行 v1.14.4」→ v1.14.6（存量漂移，实际已是 1.14.5） |
| `docs/launch-runbook.md` | 头部加域名迁移说明；§0.1 部署顺序；§0.4 改为「仅 Next / Nuxt 在用」；新增 §0.5（EdgeOne release 分支机制）；§1 Nest 域名、`CORS_ORIGINS`、自定义域接入步骤改 DNSPod（旧 Cloudflare DNS 做法压成一条历史指引）；§2 / §3 React / Vue 的现状表、环境变量、部署步骤、回滚改 EdgeOne，新增 §2.6 EdgeOne 迁移复验（待验收）；§4 / §5 域名；§6 website 域名、生产分支与备案号说明；§7 contract-diff 域名。**章节号不重排**（被 progress.md 等多处引用）；带日期的冒烟勾选与事故注记不回改 |
| `docs/requirements.md` §12–§13 | 域名表与平台分工（707、759 行的 Vercel / `vercel.json` 表述） |
| `README.md`、`README.zh-CN.md` | 各 24 处域名、平台表 React / Vue 行、API 文档链接 |
| `CONTRIBUTING.md`（2 处）、`.github/ISSUE_TEMPLATE/config.yml`（1 处）、`.github/DISCUSSION_TEMPLATE/q-a.yml`（1 处文档站链接）、`.github/ISSUE_TEMPLATE/bug_report.yml`（1 处「官方演示站」选项的域名）、`apps/nest/docs/openapi-design.md`（1 处 + §9 新行） | 域名 |
| `apps/*/README.md` ×6 | 域名与部署段 |
| website content | 20 处域名（`index.mdx` 6、`progress/feature-matrix.mdx` 6、`progress/roadmap.mdx` 6、`start/quick-start.mdx` 1、`frontends/next.mdx` 1）；三张平台表的 React / Vue 行；`roadmap.mdx:29` 的 `vercel.json` 句改 `edgeone.json` |

- 不动：`quick-start.mdx:130`、`next.mdx:108`（作者博客地址）；`docs/progress.md`、`docs/mechanisms.md`（3 处均为带日期的取证记录）、`docs/launch-audit.md` 与 `docs/archive/**`（只读）。
- 顺带修正的存量漂移（非本次迁移引入，单独成提交，可按需舍弃）：website `architecture/api.mdx:82`、`progress/roadmap.mdx:14` 的「契约 v1.14.1」→ v1.14.6；`apps/nuxt/nuxt.config.ts:60` 注释「react/Vue 在 CF 上不接」已过时。

### 2.10 · 验证出口（PR 开出前）

- [x] react / vue 依赖删除后 `pnpm install` 重锁 lockfile，六端门禁全绿（2026-12-12 本地实测）：react lint 0 error / 133 用例 / build；vue lint / vue-tsc / **134** 用例 / build；next lint / 182 用例 / `build:secrets`；nuxt lint / typecheck / 178 用例 / build；website lint / tsc / 9 用例 / build；nest lint / build。nest 的 e2e 本地无 `DATABASE_TEST_URL` 未跑，由 CI `nest-e2e` 把关
- [x] `check-locales`（react / next）与 `sync-locales`（vue / nuxt）全绿
- [x] 契约版本三处一致：`openapi.yaml` `info.version`、`main.ts` `setVersion`、`openapi-design.md` §9 最新行 = 1.14.6
- [x] 全仓 `grep -rn "baiwumm.com"`：只剩作者资产、三个独立项目站、变更记录与历史记录（逐条核对）
- [x] `@vercel/analytics` 归零：`grep -rn "@vercel/analytics" apps/react apps/vue`（含 lockfile、src、配置）无结果。⚠️ 不要用 `grep -i vercel` 判定——vue 的 lockfile 里有第三方依赖声明的可选 peer（`@vercel/blob`、`@vercel/functions`、`@vercel/kv`），并未安装，与本次无关
- [x] `grep -rn "vercel.json"`：只剩 next / nuxt 两个文件与历史记录
- [x] 构建产物核对：website 的 robots / sitemap 指向 `www.better-admin.cc`，新 ICP 号已进产物，旧 ICP 与旧公安号零残留；react / vue 的 bundle 内新文档站地址与新 chip 文案各 1 处，Vercel 脚本端点零残留

> 跑门禁时不要三个以上的重任务同时进行：2026-12-12 react 构建、vue 构建与 nest 的 eslint + 全量 tsc 并行时，vue 的 build 进程崩溃过一次，单独重跑即过。

> 重锁 lockfile 后 diff 应只含 `@vercel/analytics` 的移除；vue 另会多一行 pnpm 从 registry 同步的 `deprecated:` 标注（`@vue-flow/core`），属正常副产物，不手改 lockfile。
>
> **存量问题（与迁移无关，未处理）**：nest 用全量 `tsconfig.json` 跑 `tsc --noEmit` 会在 `test/setup/test-app.ts:49` 报 TS2345。CI 对 nest 不跑 tsc（`nest build` 不含 test / scripts），所以一直没暴露；新脚本 `migrate-admin-email.ts` 在该检查下无错。

## 3 · Phase 2 DNSPod 记录

新 zone 现状（2026-12-13）：7 条记录**全部建成并生效**（`nslookup` 逐条核对通过；解析值见 §5 预验证）。接入值以各平台控制台实际提供为准；EdgeOne Pages 的自定义域名 CNAME 形如 `<域名>.pages.dnsoe5.com`（实测 react 项目走 `dnsoe6`，按控制台给的为准）。

| 记录 | 类型 | 指向 | 用途 |
| --- | --- | --- | --- |
| `@` | CNAME（或 A，按 EdgeOne 控制台） | EdgeOne 接入值 | 裸域 → 301 → www |
| `www` | CNAME | EdgeOne 接入值 | 文档站 |
| `react` | CNAME | EdgeOne 接入值 | React 端 |
| `vue` | CNAME | EdgeOne 接入值 | Vue 端 |
| `next` | CNAME | Vercel 提供（`*.vercel-dns-*.com`） | Next.js |
| `nuxt` | CNAME | Vercel 提供 | Nuxt |
| `api` | CNAME | Render 提供（`<service>.onrender.com`） | NestJS API |

旧 zone（DNSPod，`baiwumm.com`）原有 6 条项目记录，**已于 2026-12-13 全部删除**（用户拍板不留回滚窗口，验证见 §5）。保留下表作记录：

| 主机记录 | 原指向（实测） | 状态 |
| --- | --- | --- |
| `better-admin` | CNAME `better-admin.baiwumm.com.pages.dnsoe5.com` | 已删（2026-12-13） |
| `react` | CNAME `414a5924af0762bd.vercel-dns-017.com` | 已删（2026-12-13） |
| `vue` | A `216.198.79.1`（Vercel） | 已删（2026-12-13） |
| `next` | A `216.198.79.65`（Vercel） | 已删（2026-12-13） |
| `nuxt` | A `216.198.79.1`（Vercel） | 已删（2026-12-13） |
| `nest` | CNAME `better-admin.onrender.com` | 已删（2026-12-13） |

执行顺序：先做 §4 的项目创建 / 域名添加拿到各平台接入值，再回本表配记录；两节可交错推进，均不依赖 Phase 1 新代码。

## 4 · Phase 3 平台绑定新域（已完成，2026-12-13）

**EdgeOne Makers（三个项目）**——先上线的是旧代码构建，仅用于预检：

website 项目控制台现值（2026-12-13 截图），构建配置与 `edgeone.json` 逐项一致，**这一段不用动**：

| 项 | 现值 | 迁移动作 |
| --- | --- | --- |
| 框架预设 / 根目录 / 输出目录 | Other / `apps/website` / `out` | 不变 |
| 编译命令 / 安装命令 | `pnpm build` / `pnpm install --frozen-lockfile` | 不变 |
| 构建规格 / Node.js 版本 | 4 核 8GB / `22.11.0`（控制台下拉） | 控制台建议同步改为 `22.21.1`（`edgeone.json` 优先，两处一致防困惑） |
| 环境变量 | **空** | 无需处理 |
| 生产环境 | 域名 `better-admin.baiwumm.com`；关联分支 `main`；自动部署开启 | 关联分支改 `website-release`；加两个新域名 |
| 预览环境 | 所有无环境分支；自动部署关闭 | 保持关闭 |

- [x] website 环境变量为空——备案号、站点地址不会被控制台的旧值盖掉（截图已确认；`NEXT_PUBLIC_ICP` / `NEXT_PUBLIC_POLICE` / `NEXT_PUBLIC_SITE_URL` 都没配，代码默认值直接生效）
- [x] website：生产环境的关联分支 `main` → `website-release`（2026-12-13 已改）。此后 main 上的 push 不再触发 website 的生产构建；`website-release` 此刻与 main 是同一个提交，无需重新部署
- [x] website：生产环境加域名 `www.better-admin.cc` 与裸域 `better-admin.cc`，HTTP→HTTPS 301 与 HSTS 已开启；旧域绑定已移除（2026-12-13）
- [x] react 新建项目并完成 `edgeone.json` 实测：通过（2026-12-13，记录见下）
- [x] react：生产环境关联 `react-release`、加域名 `react.better-admin.cc`、配构建变量（2026-12-13）
- [x] vue：同构（`vue-release`、`vue.better-admin.cc`、构建变量）（2026-12-13）
- [x] 三个项目的**预览环境自动部署均为关闭**（2026-12-13）
- [ ] 三个 release 分支的自动镜像在合入后才开始工作；手动重建用控制台按钮或 `git push --force origin main:refs/heads/<release 分支>`

> **关联分支可以修改（2026-12-13 已验证）**：website 项目的生产环境已由 `main` 改为 `website-release`。官方[构建指南](https://pages.edgeone.ai/zh/document/build-guide)写的是「生产、预览为系统环境，二者的名称与关联分支固定，不支持修改」，与实际不符，以实践为准（token-usage 也是这样运行的）。这是 release 分支机制的前提，现已成立。

**`edgeone.json` 位置实测记录（2026-12-13，react 新项目，未绑自定义域名）**：

- 做法：新建项目，根目录 `apps/react`，生产关联分支选 `feat/domain-migration`，触发首次构建。
- 结果：**读到了 `apps/react/edgeone.json`**。构建日志开头为 `Start validating the configuration file` → `End validating!`，随后 `[StaticAssetsBuilder] BuildScript: npx --yes pnpm@11.24.0 build`——执行的正是在文件里写的 `buildCommand`，这串字符不可能来自控制台的自动检测。构建成功，首页可访问。
- vue 与 website 同构（文件都在各自的根目录下），不再单独实测；website 的裸域跳转要绑定自定义域名后才能验证，列入 §6。

> **判读只认构建日志**：EdgeOne 对单页应用会自动提供页面回退，「深链能打开」说明不了 `edgeone.json` 被读取。另外 `*.edgeone.run` 这类平台域名必须用控制台「预览」按钮生成的链接访问（有效期 3 小时），直接请求返回 401——这是[平台规则](https://pages.edgeone.ai/zh/document/error-codes)，绑定自定义域名后不受限制。

**Vercel**：

- [x] next / nuxt：新域名已绑定（2026-12-13）
- [x] react / vue：两个 Vercel 项目**已删除**（2026-12-13；原方案为断开 Git 冻结 7 天，用户直接删除，回滚影响见 §8）

**Render（nest）**——Build 段已由截图核实，无需改动：

| 项 | 现值（2026-12-12 截图） | 迁移动作 |
| --- | --- | --- |
| Branch | `main` | 不变 |
| Root Directory | `apps/nest` | 不变（目录外变更不触发部署） |
| Build Command | `pnpm install && pnpm build` | 不变 |
| Build Filters | Included / Ignored 均为空 | 不变（用不上） |

- [x] Auto-Deploy 开启（改 `CORS_ORIGINS` 触发过一次部署，`uptimeSeconds` 归零重计可证）
- [x] Custom Domains 加 `api.better-admin.cc`，旧域绑定已移除；证书自动签发（2026-12-13）

## 5 · Phase 4 环境变量、部署触发与合入闸门

| 位置 | 变量 | 值 |
| --- | --- | --- |
| EdgeOne react / vue 构建变量 | `VITE_API_BASE_URL` | `https://api.better-admin.cc/api`（已配并经产物验证：env chunk 内 `apiBaseUrl` 即此值） |
| Render nest | `CORS_ORIGINS` | 终态两域：`https://react.better-admin.cc,https://vue.better-admin.cc`（已配并经预检验证：新 Origin 回显、旧 Origin 拒绝） |
| EdgeOne website（可选） | `NEXT_PUBLIC_SITE_URL` | `https://www.better-admin.cc`（不配则用 §2.3 的默认值） |

- 漏配 `VITE_API_BASE_URL` = 线上调 `localhost:3000/api` 全挂（Vite 构建期静态替换，runbook 既有教训）。

**合入闸门（用户点合入前逐项确认）**：

- [x] 分支门禁六端全绿（§2.10），PR 的 CI 全矩阵绿（33 项，2026-12-13）
- [x] DNSPod 新 zone 7 条记录生效（2026-12-13 `nslookup` 逐条核对通过）
- [x] EdgeOne：website 生产分支为 `website-release`，react / vue 为 `react-release` / `vue-release`；三个新域名已绑定、证书已签发；构建变量已配；`edgeone.json` 位置已实测识别；三个项目的预览环境自动部署为关闭
- [x] Vercel：next / nuxt 新域名已绑定；旧 react / vue 项目已删除
- [x] Render：`api.better-admin.cc` 已绑定，`CORS_ORIGINS` 为终态两域，Auto-Deploy 开启
- [x] 新域名六端以旧代码版本可访问（2026-12-13 预验证通过：六端 200 / 307 预期、react / vue 深链 200、产物 API 地址为新域、CORS 新 Origin 回显、`/api/health` 200 信封）
- [ ] **UptimeRobot 探活 URL 已改为 `https://api.better-admin.cc/api/health`**（旧 URL 已随域名删除而失效，不改则探活持续 Down、Render 免费层 15 分钟休眠；HTTP(S) 类型不变）
- [ ] 全部勾选后由用户合入

## 6 · Phase 5 验收（2026-12-13 合入 `baaac93f` 后执行，进行中）

- [ ] **平台侧的部署记录为成功**：EdgeOne react / vue ✅（内容实证：env chunk 全新、chunk 哈希已换）、Vercel next ✅（SSR HTML 内 chip 文案已是「云端部署」）、Render ✅（`docs-json` 1.14.6）；**EdgeOne website ❌ 合入 16 分钟后仍是旧版构建——待用户查看该项目部署记录（唯一卡点）**；Vercel nuxt 待用户在 dashboard 确认（SPA 壳无内容指纹，同机制推断已部署）。**workflow 的绿勾不算数**——release 分支机制只负责镜像，不校验平台的构建结果，token-usage 写错 `nodeVersion` 后每次部署都失败而 CI 一路绿，线上静默冻结了两天
- [x] Actions 里 `deploy-react` / `deploy-vue` / `deploy-website` 三个 workflow 运行成功（合入后 3 秒内全部完成，只说明镜像已完成）
- [x] 六端首页 200；website 的 `http://` → `https://` 301 生效（EdgeOne 平台层 301 到 https://www）；**HSTS 响应头缺失**——需在 EdgeOne 控制台 website 项目开启
- [x] **SPA 深链刷新 200**（react / vue 各抽 `/settings/users`，直开与刷新均 200）
- [ ] 裸域 `better-admin.cc` 301 → `www.better-admin.cc`，路径与查询串保留——随 website 新构建生效（`edgeone.json` 的 redirects），当前 200 直出旧版
- [x] react / vue 产物 chunk 核验：env chunk 内 `apiBaseUrl` / `docsUrl` / homepage 均为新域、`blogUrl` 保留，`localhost` 零残留
- [x] 带 `Origin: https://react.better-admin.cc` / `vue.` 打 Nest，CORS 回显正确；旧 Origin 已被拒绝（预检无 `access-control-allow-origin` 回显）
- [x] 登录全链路：`demo-login` 200 → `/auth/me` 200 → `/auth/refresh` 200 → `logout` 204；Next 未登录 307 → `/sign-in` 属预期
- [x] `GET https://api.better-admin.cc/api/health` 返回 200 信封；`https://api.better-admin.cc/docs-json` 的 `info.version` 为 **1.14.6**（⚠️ 路径不带 `/api` 前缀——Swagger 文档路由不走全局前缀，2026-12-13 实测）
- [x] next 新域名下 auth 接口 22 连发失败登录 → **20×401 + 2×429**，与 2026-10-14 上线口径一致（Vercel WAF 限流规则条件只有路径，新域自动适用）
- [x] contract-diff：`nuxt.better-admin.cc/api` vs `api.better-admin.cc/api` 全部端点响应结构一致，退出码 0（经 Infisical 注入 `CONTRACT_PASSWORD`；⚠️ Git Bash 下跑 `infisical run --path /shared` 需加 `MSYS_NO_PATHCONV=1`，否则 `/shared` 被错误转换成 Windows 路径）
- [ ] website：canonical / sitemap / robots 指向 www 新域、`/api/search` 静态索引 200、404 页生效、OG 图 200——随 website 新构建后复核
- [ ] website 页脚：新 ICP 号展示、公安号条目隐藏——随 website 新构建后复核
- [ ] 浏览器 GUI 走查（用户执行）：六端登录、Dashboard、Dark Mode

> **过渡态已随合入消除的部分**：react / vue / next / nest 的新构建均已上线（旧域名链接、旧备案号、`@vercel/analytics` 在这几端已不存在）。**website 是唯一仍跑旧构建的端**（页脚旧备案号、sitemap 旧域），其新构建落地后过渡态全部结束。

## 7 · Phase 6 事后记录与清理

**验收通过后**：

- [ ] 线上演示邮箱修正：在 `apps/nest` 下 `infisical run --env prod --path /shared --path /nest -- pnpm tsx scripts/migrate-admin-email.ts`，随后在个人中心确认显示新邮箱
- [ ] GitHub 仓库 Homepage（现值 `https://better-admin.baiwumm.com`）→ `https://www.better-admin.cc`
- [ ] `docs/progress.md` 置顶新增迁移条目；`docs/mechanisms.md` 补 EdgeOne Pages 行为结论（`rewrites` 不支持外部 URL、release 分支机制、`$host` 变量、`edgeone.json` 位置与关联分支可改的实测）与 Render Root Directory 作用域
- [ ] 顺手验证：这条只改 `docs/` 的提交不应触发任何一端部署（Render Events 无新部署、三个 workflow 未运行、Vercel 为 skipped）
- [ ] 本手册归档到 `docs/archive/domain-migration.md`

**旧域名清理（原计划 7 天后执行，2026-12-13 用户拍板提前完成）**：

- [x] DNSPod `baiwumm.com` zone：6 条旧记录全部删除，旧域名解析已失效（NXDOMAIN 实测）
- [x] Vercel：react / vue 两个项目删除（Analytics 历史数据不导出，决策 #15）；next / nuxt 项目上的旧域名绑定**待确认清理**（DNS 已删，绑定残留无害但应清掉）
- [x] Render：`nest.baiwumm.com` 域绑定已移除
- [x] EdgeOne website 项目：旧域名绑定已移除
- [x] 复核旧 Origin 已不再被 Nest 放行（2026-12-13 预验证通过）
- [x] UptimeRobot 探活 URL 改新域——**此项因域名删除而提前为紧急项**，见 §5 合入闸门

## 8 · 回滚预案

- **代码侧**：Phase 1 未合入前不生效，关闭 PR 或 `git revert` 即可。
- **部署侧（合入后）**：旧域名与旧平台绑定已删除（2026-12-13），**DNS 层没有退路**——回滚手段是各平台的版本回滚：EdgeOne 控制台回滚到上一部署、Vercel Instant Rollback（next / nuxt）、Render 回滚上一版本。这些回滚都在**新域名**上生效，不涉及 DNS 变更。
  - 若需整体退回旧域名方案：先各平台回滚版本，再重建旧 DNS 记录与旧平台绑定（原指向见 §3 表格与 git 历史，分钟级可配；EdgeOne / Render / Vercel 侧的域名需重新添加），Vercel 的 react / vue 项目需重建（从 git 历史（合入前的 main）找回 `vercel.json` 与 `@vercel/analytics`，重连仓库）。
- **无 301 链**：旧域名不再解析，无跳转概念；收藏旧域名的访问者需自行换新域名。

## 9 · 风险与备忘

1. **`edgeone.json` 的文件位置**：已实测通过（2026-12-13，§4）——EdgeOne 从控制台「根目录」读取。以后在 EdgeOne 新建项目或调整根目录时，文件必须留在该项目的根目录下。
2. **Vite 构建期变量**：`VITE_API_BASE_URL` 漏配即线上全挂；验收以 chunk 爬取兜底。
3. **平台环境变量盖掉代码默认值**：备案号、站点地址、docsUrl 都可能在控制台被显式配置过旧值，§4 逐项核对。
4. **旧 Vercel react / vue 项目已删除**（2026-12-13）：无法按原方案保留冻结回滚；若需回退到 Vercel 托管，须重建项目（§8）。
5. **SPA 深链回退**：`edgeone.json` 的 rewrites 与域名切换同批上线，验收第一优先级。
6. **`@vercel/analytics` 移除**：react / vue 页面访问统计下线，next / nuxt 保留。
7. **CORS 为终态两域**：代码与 Render 均已配置并经预检验证（新 Origin 回显、旧 Origin 拒绝）；旧域名已删，无过渡期。
8. **公安备案合规**：未批复前页脚隐藏，不展示占位号。
9. **Next / Nuxt 留 Vercel**：postgres.js TCP 直连，EdgeOne 函数运行时不可用。
10. **一致性**：本迁移不改 Schema / 业务规则 / API 结构；唯一的契约变更是 `servers` 与版本号。
11. **nest e2e 本地限制**：需自备 `DATABASE_TEST_URL`，无则 CI `nest-e2e` 把关。
12. **中间态 push 防护**：Phase 1 全程在特性分支，`push main` 只有 PR 合入一次。
13. **workflow 绿勾不等于平台构建成功**：三个 deploy workflow 只做镜像；`nodeVersion` 不在预装列表等问题要到平台部署记录里才看得到。合入后第一件事是去 EdgeOne 控制台确认三个项目都部署成功。
14. **预览环境自动部署保持关闭**：预览环境覆盖所有未分配分支，开着会让无关推送触发另两个项目的构建。
15. **平台域名有访问保护**：`*.edgeone.run` 必须用控制台「预览」链接访问（3 小时有效），直接请求返回 401；自动化验证一律走自定义域名。
16. **合入前的过渡窗口（2026-12-13 起真实存在）**：新域名上六端跑的是迁移前构建——文档站页脚旧备案号、四端与文档站内的旧文档站链接不可达（旧域名已删）。窗口从 DNS 生效持续到 PR 合入，**建议尽快合入**缩短它。
17. **UptimeRobot 探活**：旧 URL 已随域名删除失效，探活持续 Down 会让 Render 免费层 15 分钟休眠——改 URL 是合入前唯一紧急待办（§5 闸门），HTTP(S) 类型不变。
