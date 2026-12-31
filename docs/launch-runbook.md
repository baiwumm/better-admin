# Better Admin 上线操作手册

> **状态（2026-12-18）**：React / Vue / Next.js / Nuxt / Svelte / NestJS 与文档站均已上线（线上即演示环境，Nest / Next / Nuxt `DEMO_MODE=true`）；Svelte 端 M0–M4 与补收尾已实现（Playground 10 路由 = 9 页演示 + 1 页不支持提示；30 项可适用功能全部 ✅），2026-12-18 验收通过并首次上线 `svelte.better-admin.cc`（首上线修复：EdgeOne 构建 Node 升 `24.18.0`、SPA fallback 统一 `index.html`，见 §8）；Java 后端只交付代码、不部署。待办与未修项见 [`docs/code-review-backlog.md`](./code-review-backlog.md)；历史取证见已归档的 [`docs/launch-audit.md`](./launch-audit.md)。
> **域名**：统一 `better-admin.cc`（`www.` 文档站、`react.` / `vue.` / `next.` / `nuxt.`、`svelte.`、`api.` 为 NestJS）；Svelte 首次上线步骤、`svelte-release` 初始化与冒烟清单见 §8。
> **使用方式**：按「全局节」顺序逐端部署，每完成一端的部署与冒烟，把结果记入该端的冒烟勾选表。

---

## 0 · 全局节

### 0.1 上线顺序（必须遵守）

```text
① Nest（Render，新增 Svelte 域名 CORS）→ ② Nest 外部保活 → ③ React / Vue / Svelte（腾讯云 EdgeOne Makers）→ ④ Next / Nuxt（Vercel）→ ⑤ website（腾讯云 EdgeOne Makers 静态导出）→ ⑥ 收官线上契约冒烟
```

Nest 必须最先：React / Vue / Svelte 的 API 直接指向它；保活必须紧随其后（Render 免费层 15 分钟不活跃即休眠，且 Nest 进程内的日志 / refresh_token 清理 cron 依赖常驻才执行）。Svelte 首次上线前须先在 Render 的 `CORS_ORIGINS` 追加 `https://svelte.better-admin.cc`（该变量一旦设置即整体替换内置白名单，漏了则所有请求被拦，详见 §8）。

### 0.2 数据库与密钥总则

- 除文档站与只交付代码、不部署的 Java 端外，各线上应用共用**同一个 Supabase PostgreSQL**：dev 与线上本就是同一个库，任何环境都不存在「独立测试库」，线上冒烟因此只做只读 + 登录验证。
- `DATABASE_URL` 一律使用 **6543 transaction pooler** 端口（本地 dev 用 5432 session pooler 的差异不要带上线）；**URL 中禁止携带 `sslmode` 参数**——SSL 由代码层配置，URL 带了会因证书链校验连库失败。
- 数据库 TLS 默认保留兼容模式；生产建议设置 `DATABASE_SSL_REJECT_UNAUTHORIZED=true` 使用系统信任链验证服务端证书。若使用私有 CA，设置 `DATABASE_SSL_CA_CERT` 为 PEM 证书（配置后强制校验，不能与上一项 `false` 同时使用）。Nest 迁移与 Next / Nuxt 日志清理脚本共用同一口径。
- JWT 密钥：`JWT_SECRET` 必填强随机值（Nest 缺失或纯空白**启动即抛错**，无明文兜底）；`JWT_REFRESH_SECRET` 建议独立设置，留空回退 `JWT_SECRET`。
- Supabase Storage 密钥使用**新 API key 体系**：`SUPABASE_SECRET_KEY` 取 `sb_secret_` 前缀的 Secret key（走 `apikey` 请求头）；旧 service_role JWT key 2026 年底废弃，不要再用。
- `SEED_ADMIN_PASSWORD` **仅对全新库首次 seed 生效**：共库已有 admin，重跑 seed 走 `onConflictDoNothing` 不会覆盖现有密码——线上配置可不管此变量。
- 环境变量只在各平台后台配置；**任何真实密钥不进仓库、不进文档、不进聊天记录**。

### 0.3 Vercel 防火墙限流规则（2026-10-14 新增，Next / Nuxt 两项目各自配置）

背景：Next / Nuxt 的 `/api/auth/*` 三个公开入口（`login` / `demo-login` / `refresh`）应用层无限流，且线上 `DEMO_MODE=true` 时 `demo-login` 可免密铸造会话；各线上应用共用同一个 Supabase 库，接口被刷会先拖垮 6543 pooler 连接。故在 **Vercel WAF** 平台层配限流——零代码改动，且被 429 的请求不产生函数调用。

**规则内容**（Dashboard → 项目 → Firewall → Configure → 新建 Rate Limit 规则「Auth API 限流 · IP 防刷」，`next` 与 `nuxt` 两个项目**各配一份**）：

| 项 | 值 |
| --- | --- |
| If | Request Path **starts with** `/api/auth/` |
| Rate Limit | Fixed Window，**60 seconds / 20 requests**，Key = **IP Address** |
| Then | **Too Many Requests (429)** |

**为什么配平台层而非代码层**：`vercel.json` 的 `routes.mitigate` 只支持 challenge / deny、不支持 rate limit；serverless 实例内存限流不可靠；DB 计数反给共库加压。Vercel WAF Rate Limiting 全套餐可用（注意 Hobby 每项目仅 1 条 rate limit 规则额度、自定义规则共 3 条；「触发后按 IP 拉黑一段时间」的持久化动作需 Pro）。

**验证（2026-10-14 实测，两端结果一致）**：25 并发失败登录（用不存在的用户名，无副作用、不写日志）→ 前 20 个 `401`（放行到应用）+ 第 21 个起 `429`，分界正好落在 20 次；等待窗口过后单发恢复 `401`。⚠️ Fixed Window 语义：触发后整个 60 秒窗口内继续 `429` 属预期，不是故障。

**注意事项**：

- 规则只存在于 Vercel Dashboard（按项目隔离），**不随仓库走**——重建项目 / 换团队必须按本节重配并复测。
- 计数器**按 region 维度**统计，多 region 流量可能超出单 region 限额——护栏而非硬保证。
- IP 维度在共享 NAT（办公室 / 运营商 CGNAT）下可能误伤，20 次/分对真人足够宽松，勿盲目调低。
- Nest（Render）不在 Vercel 规则覆盖内；React / Vue 的 API 走 Nest，如需同等防刷需另行评估（暂未做）。

### 0.4 Vercel 构建按目录过滤（2026-11-19 新增；2026-12-12 起仅 Next / Nuxt 在用）

Next / Nuxt 两个 Vercel 项目配置了 `ignoreCommand`：`git diff --quiet HEAD^ HEAD -- .`（写在各端 `vercel.json`）。提交未触及该应用目录时跳过构建，避免文档、后端或其它端的改动也触发全量构建（免费额度约 100 次构建/天，一次推送会消耗 preview + production 两份额度）。React / Vue 在 Vercel 期间（2026-11-19 至 2026-12-12）用的是同一机制，迁 EdgeOne 后改用 §0.5。

- **前提**：Vercel 项目 Settings → General 的 **Root Directory** 必须分别指向 `apps/next`、`apps/nuxt`；Root Directory 调整后需重核本条。
- **为什么不用面板开关**：Vercel 自带的「Skip deployments when there are no changes to the root directory or its dependencies」要求仓库使用 npm / yarn / pnpm / Bun **workspaces**，未被 workspace 定义覆盖的改动一律视为全局改动并部署所有应用。本仓刻意不引入 pnpm workspace（AGENTS §3，各端独立 lockfile），该开关因此不生效（2026-11-19 实测：纯文档提交 `31ced24` 仍触发四端构建），故改用 `ignoreCommand`。
- **语义**：命令在项目根目录执行，退出码 0 = 跳过构建，非 0 = 继续构建。
- **限制**：比较的是本次提交与其父提交；PR 最后一个提交未触及该目录时预览会跳过（此前提交已生成对应预览，内容一致）。
- **验证方式**：提交一次只改 `docs/` 的改动，两个项目的 Vercel 检查应为 skipped 且不产生新部署；反之只改某一个 `apps/*` 时，仅该项目构建。
- **回滚**：删除 `ignoreCommand` 即恢复「每次提交全量构建」。

### 0.5 EdgeOne 构建按目录过滤（2026-12-12 新增，React / Vue / Svelte / website 通用）

EdgeOne Makers 生产环境的自动部署关不掉，无法像 Vercel 那样按目录跳过构建。做法是让生产环境只跟随一个专用 release 分支，而该分支仅当对应目录变化时才由 workflow 更新：

| 应用 | workflow | 监听路径 | release 分支 |
| --- | --- | --- | --- |
| React | `.github/workflows/deploy-react.yml` | `apps/react/**` | `react-release` |
| Vue | `.github/workflows/deploy-vue.yml` | `apps/vue/**` | `vue-release` |
| Svelte | `.github/workflows/deploy-svelte.yml` | `apps/svelte/**` | `svelte-release` |
| website | `.github/workflows/deploy-website.yml` | `apps/website/**` | `website-release` |

- **机制**：push 到 `main` 且触及监听路径时，workflow 把该提交 `git push --force` 到 release 分支；EdgeOne 生产环境的关联分支指向它，于是只有相关改动会触发构建，main 上的其余提交到不了 release 分支。
- **初始化**：`git push origin main:refs/heads/<release 分支>` 建分支 → EdgeOne 控制台「环境管理 → 生产 → 编辑 → 关联分支」切到该分支（自动部署保持开启，它关不掉）。四个分支由 workflow 强推维护——**不要删除，也不要直接往里提交**。Svelte 端已于 2026-12-18 首次上线时由 `deploy-svelte.yml` 自动初始化 `svelte-release`（新建项目仍按上述顺序先建分支再关联）。
- **合入方式**：workflow 只在 push 到 `main` 时触发；仓库只允许 squash 合入，PR 合并后自动完成镜像。push 其他分支（含 PR）不触发生产部署。
- **手动重建**（改了控制台配置、没有代码改动时）：控制台「重新部署」，或 `git push --force origin main:refs/heads/<release 分支>`。
- **限制**：release 分支是 main 的完整镜像（含其它目录），构建只用得到自己目录的文件，无副作用；同一应用连续两次 push 由 `concurrency` 串行，旧的 run 不会覆盖新的部署。
- **预览环境必须保持自动部署关闭**：EdgeOne 每个项目自带生产与预览两个环境，预览关联「所有未分配给其他环境的 Git 分支」，即 `main` 与另外两个 release 分支也在其中。一旦开启，合入时的 main push 与每次强推 release 分支都会让另两个项目各做一次无意义的预览构建。
- **workflow 绿勾不等于平台构建成功**：workflow 只负责镜像，不校验 EdgeOne 的构建结果；改过 `edgeone.json`（尤其 `nodeVersion`，必须在官方预装列表内）或发布后，到 EdgeOne 控制台看部署记录。
- **验证方式**：提交一次只改 `docs/` 的改动，四个 workflow 均不运行；只改某一个 `apps/*` 时，仅对应的 workflow 运行。
- **回滚**：EdgeOne 控制台回滚到上一版本（具体入口以控制台为准）。

### 0.6 安全响应头与缓存策略（2026-12-31 更新）

- **Next / Nuxt（Vercel）**：已进仓库——`apps/next/next.config.mjs` 的 `headers()` 与 `apps/nuxt/vercel.json` 的 `headers` 下发 `X-Content-Type-Options: nosniff`、`X-Frame-Options: DENY`、`Referrer-Policy`、`Permissions-Policy`，以及 `Content-Security-Policy-Report-Only`（先只观察不阻断；HeroUI / 主题内联脚本需要 `'unsafe-inline'`）。
- **React / Vue / Svelte（EdgeOne）**：已进入各端 `edgeone.json` 的 `headers`。`/*` 统一下发与 Next / Nuxt 相同的基础安全头与 CSP Report-Only；三端 CSP 的 `connect-src` 额外允许 `https://api.better-admin.cc`（SPA 直连 Nest）。默认 `Cache-Control: no-cache`，随后按内容哈希目录覆盖为 `public, max-age=31536000, immutable`——React / Vue 为 `/assets/*`，Svelte 为 `/_app/immutable/*`。未哈希的 `favicon`、`logo`、`fonts`、`playground` 等公开文件保持 `no-cache`。
- **website（EdgeOne）**：也已进入 `apps/website/edgeone.json` 的 `headers`（与裸域 `$host` → `$wwwhost` 的 301 `redirects` 并存，无需再改控制台）。安全头同上；CSP Report-Only 的 `connect-src` 只含 `'self'`（文档站搜索走同源静态索引 `/api/search`，无外部运行时数据请求）。缓存按文档站单独口径：**不在 `/*` 覆盖 `Cache-Control`**，HTML 与未哈希静态文件保持 Makers 默认（HTML 默认 `max-age=0` 重验证，不套用 SPA 的 `no-cache`），仅对 `/_next/static/*` 覆盖 `public, max-age=31536000, immutable`。
- **验收**：部署后 `curl -I` 请求首页与任一 SPA 深链，确认安全头齐全且 `Cache-Control: no-cache`；再请求实际构建产物中的 `/assets/<哈希文件>.js`（React / Vue）、`/_app/immutable/<哈希文件>.js`（Svelte）或 `/_next/static/<哈希文件>.js`（website），确认 `Cache-Control: public, max-age=31536000, immutable`。website 额外确认首页 / 文档页 `Cache-Control` 仍为平台默认（`max-age=0`）、`https://better-admin.cc/` 301 到 `https://www.better-admin.cc/`。CSP Report-Only 不应阻断页面，控制台会打印违规报告，确认无关键资源被拦后再评估转强制。

---

## 1 · Nest（Render）— 第一个部署

| 项 | 值 |
| --- | --- |
| 平台 | Render（免费 Web Service） |
| 域名 | `https://api.better-admin.cc`（`better-admin.cc` zone 托管在腾讯云 DNSPod） |
| Root Directory | `apps/nest`（目录外的变更不触发自动部署；Build Filters 留空即可） |
| Build Command | `pnpm install && pnpm build`（或按 Render 默认补 install） |
| Start Command | `node dist/main.js` |
| 端口 | Render 自动注入 `PORT`，**无需配置**（`main.ts` 读 `process.env.PORT ?? 3000`） |
| Health Check Path | `/api/health`（Render 侧填这个路径；⚠️ 必须带 `/api` 全局前缀，不是 `/health`） |

### 1.1 环境变量表

| 变量 | 必填 | 取值说明 |
| --- | --- | --- |
| `DATABASE_URL` | ✅ | Supabase **6543** transaction pooler 连接串；禁止带 `sslmode` |
| `DATABASE_SSL_REJECT_UNAUTHORIZED` | 建议 | 生产设 `true`，使用系统信任链验证数据库服务端证书 |
| `DATABASE_SSL_CA_CERT` | 可选 | PEM 自定义 CA；配置后强制校验，不能与上一项 `false` 同时使用 |
| `JWT_SECRET` | ✅ | 强随机串；缺失/纯空白启动即抛错 |
| `JWT_REFRESH_SECRET` | 建议 | 独立强随机串；留空回退 `JWT_SECRET`（空串视为未设置） |
| `JWT_EXPIRES_IN` | 可省 | 默认 `1h` |
| `REFRESH_EXPIRES_IN` / `REFRESH_EXPIRES_IN_SHORT` | 可省 | 默认 `30d` / `1d`（记住我 / 短会话） |
| `CORS_ORIGINS` | ✅ | `https://react.better-admin.cc,https://vue.better-admin.cc,https://svelte.better-admin.cc`——**列出 React / Vue / Svelte 三域**（Next / Nuxt 独立全栈不调本服务）。该变量一旦设置就整体替换内置列表；不设才用 main.ts 内置白名单（含 localhost 六端口 + 三生产域） |
| `DEMO_MODE` | ✅ | `true`（2026-09-22 拍板：线上即演示环境；开启后非白名单写请求一律 403 `DEMO_READONLY`，并开放 `POST /api/auth/demo-login` 快捷登录） |
| `LOG_API_SKIP_GET` | ✅ | `true`（演示环境 GET 不落 api 日志降噪；非 GET 照记） |
| `THROTTLE_ENABLED` | 可省 | 默认 `true`（契约 v1.14.1：auth 三口限流开关，login/demo-login 20 次/60s per IP、refresh 60 次/60s，超限 429 `TOO_MANY_REQUESTS`；进程内存计数不碰库。保持默认开启即可，勿关） |
| `LOG_API_ENABLED` | 可省 | 默认 `true` |
| `LOG_CLEANUP_*` / `REFRESH_TOKEN_CLEANUP_*` | 可省 | 默认每日北京时间 03:00 / 03:30，保留 30 天 |
| `SUPABASE_URL` | ✅ | `https://<project>.supabase.co`（头像上传中转） |
| `SUPABASE_SECRET_KEY` | ✅ | `sb_secret_` 前缀 Secret key（严禁提交/外泄） |
| `SEED_ADMIN_PASSWORD` | 无需 | 已上线库不生效（见 0.2） |

### 1.2 部署步骤

1. Render 创建 Web Service，连接本仓库，Root Directory 指向 `apps/nest`，填 Build / Start Command 与 1.1 全部环境变量。
2. 部署完成后验证 `GET https://api.better-admin.cc/api/health` 返回 200 信封。
3. **本地跑一次 `pnpm storage:init`**（幂等创建 Supabase `avatars` bucket，public read；只需一次，与 Render 部署无依赖关系）。
4. **立即配置外部保活（必做，见 0.1②）**：UptimeRobot 或 CF Worker Cron，每 5-10 分钟以 **HTTP(S) 类型**探测 `https://api.better-admin.cc/api/health`。⚠️ **禁止选 PING（ICMP）类型**——它不发 HTTP 请求、URL 路径对它无意义，且 Render 入口不响应 ICMP，结果永远是 Down 而服务其实健康（本次上线即因此空转，见 §1.3 注记与 `docs/mechanisms.md` §39）。

> ⚠️ Render 自带的 Health Check Path **不等于保活**：它只服务于平台监控与部署失败判定，不计入外部入站流量、**不会阻止免费层 15 分钟休眠**——上一步的外部探活不能被它替代，两者都要配。

### 自定义域接入（`api.better-admin.cc`，zone 托管在腾讯云 DNSPod）

1. Render：Settings → Custom Domains → 添加 `api.better-admin.cc`，记下它给的 CNAME 目标（形如 `<service>.onrender.com`）。
2. DNSPod 给 `better-admin.cc` zone 添加 CNAME：`api` → `<service>.onrender.com`（明文解析，前面没有代理层）。
3. 回 Render 完成验证，证书由 Render 自动签发。
4. 构建按目录触发：Root Directory 已设为 `apps/nest`，只有该目录下的变更会触发自动部署；改环境变量与手动部署不受此限制，照常部署。

> 旧域 `nest.baiwumm.com` 于 2026-09-23 上线时走的是 Cloudflare DNS（灰云直连；开橙云须处理 SSL 模式、`/api/*` 缓存、代理超时、Bot 拦截四件事）。DNS 迁至 DNSPod 后那套做法不再适用，原文见 git 历史（2026-12-12 域名迁移之前的版本）；§1.3 中与旧域有关的取证记录按「历史不回改」保留。

### 1.3 上线后冒烟清单（✅ 2026-09-23 实测全绿）

- [x] 自定义域灰云直连生效：DNS 解析链 `nest.baiwumm.com → better-admin.onrender.com → gcp-us-west1-1.origin.onrender.com.cdn.cloudflare.net`——解析穿透 CNAME 到 Render 侧，未被本 zone 代理接管
- [x] `GET /api/health` 200 + 正确信封 `{"status":"ok","uptimeSeconds":711,…}`
- [x] `POST /api/auth/login` 真实 admin 账号 200（accessToken 正常签发）
- [x] `POST /api/auth/demo-login` 200——⚠️ **body 必填 `{"kind":"admin"|"random"}`**（DTO `@IsIn` 校验，空 body 会 400，这是校验拒绝不是故障）；`admin` / `random` 两档均实测 200 且 `/auth/me` 可用
- [x] CORS 预检：`react` / `vue` 两域均 204 + `Access-Control-Allow-Origin` 正确回显 + 全方法放行
- [x] 外部保活：UptimeRobot 5 分钟 PING 已配置；部署后 uptime 711s 常驻未休眠（跨过 15 分钟阈值后的最终确认随下一端冒烟复测 uptime 连续性）
- [x] 演示只读验证：带 token `POST /users` → 403 `DEMO_READONLY`（「演示环境，禁止修改数据」）——`DEMO_MODE=true` 生效
- [x] auth 限流线上复验（契约 v1.14.1，2026-10-14 已验证）：`POST /api/auth/login` 同 IP 25 连发 → 401×22 + 429×3（少量请求散落运营商第二出口的桶，主桶第 21 个起 429），429 信封 `{ code: 'TOO_MANY_REQUESTS' }`，60 秒窗口后恢复 401；带伪造 `X-Forwarded-For` 无法绕过（计数取 trust 语义解析的真实客户端 IP）；`/api/health`（UptimeRobot 探活路径）不在限流范围、全程 200。⚠️ **部署纠偏记录**：`trust proxy` 初版设 1 不生效——Render 实际链路为 client → CF for SaaS 边缘（104.22.x.x）→ Render 内部代理（10.x 私网）→ 应用，共 **3 跳**（error 日志 `detail.xff` 取证），定值 3 后生效；`req.ip` 依赖此配置，Render 链路变化时需同步调整（取证位：error 日志 `detail.clientIp / detail.xff`）。

> **指纹判据修正（实测纠偏）**：Render 平台自身挂在 Cloudflare for SaaS 后面，任何 Render 服务的响应都带 `server: cloudflare` / `cf-ray` 头——**不能**以「有无 cf 头」判断本 zone 是否开了橙云；正确判据是 DNS 解析链（见第一条）。

> **保活类型修正（2026-09-23 二次纠偏，以本条为准）**：上表第 6 项记录的「UptimeRobot 5 分钟 **PING** 已配置」经复核**实际无效**——监控类型选成了 PING（ICMP），它只探测主机、不发 HTTP 请求（填进去的 URL 路径对它毫无意义），而 `nest.baiwumm.com` 的入口（Render 挂在 Cloudflare for SaaS 后）不响应 ICMP。后果是该监控自配置起持续 Down 6h51m 且 `No response time data`，而同期 `GET /api/health` 实测 **200 / 0.76s**——即**保活从未生效过**：Render 免费层 15 分钟休眠未被挡住，进程内日志 / refresh_token 清理 cron（每日 03:00 / 03:30 北京时间）失去常驻前提。处置：新建 **HTTP(S)** 类型监控指向 `https://nest.baiwumm.com/api/health`（5 分钟间隔），旧 PING 监控删除；改后 UptimeRobot `Up / 100% / 276ms`，`uptimeSeconds` 五次采样 111→147→173→475→1168（08:22:25→08:40:02 UTC）逐秒连续、进程零重启，末次 **1168 秒已跨过 15 分钟休眠线仍在涨 ⇒ 保活实锤生效**。第 6 项原文按 §13「历史记录不回改」保留。机理、误报识别与验证口径见 `docs/mechanisms.md` §39。

### 1.4 回滚

Render Dashboard → 该服务 → **Redeploy 上一版本**（Deployments 列表选上一个成功部署）。

---

## 2 · React（腾讯云 EdgeOne Makers；2026-12-12 随域名迁移自 Vercel 迁入）

| 项 | 值 |
| --- | --- |
| 平台 | EdgeOne Makers（纯静态 SPA 产物） |
| 域名 | `https://react.better-admin.cc`（`better-admin.cc` zone 托管在腾讯云 DNSPod：CNAME 指向 EdgeOne 给的接入值） |
| Root Directory | `apps/react` |
| 构建 | `npx --yes pnpm@11.24.0 build` → `dist/`；Node 版本、安装与构建命令都写在 `apps/react/edgeone.json`（端内 `pnpm-workspace.yaml` 仅为 pnpm 设置，非 workspace 声明） |
| 配置 | `apps/react/edgeone.json` 的 `rewrites: /* → /index.html`——**SPA 深链回退的唯一来源，缺它刷新任意深链即 404**。EdgeOne 先匹配静态资源、未命中才回退，`/assets/*`、图标等真实文件不受影响 |
| 生产分支 | `react-release`（构建按目录触发，见 §0.5） |

### 2.1 环境变量表（⚠️ 构建期注入）

| 变量 | 必填 | 取值说明 |
| --- | --- | --- |
| `VITE_API_BASE_URL` | ✅ | `https://api.better-admin.cc/api`——**构建前必须显式设置**：`.env.example` 与代码默认值都是 `http://localhost:3000/api`，Vite 构建期静态替换，漏设 = 线上调本地 API 全挂。做法：EdgeOne 项目环境变量里配置（构建期注入），或本地构建前在 shell 里 export |
| `VITE_APP_NAME` / `VITE_APP_DESC` | 可省 | 默认 Better Admin 品牌名与描述 |

### 2.2 部署步骤

1. EdgeOne Makers 新建项目：导入仓库、**Root Directory = `apps/react`**；构建命令、输出目录、Node 版本取自 `apps/react/edgeone.json`，SPA 回退也由它提供。
2. 环境变量配 `VITE_API_BASE_URL=https://api.better-admin.cc/api`。
3. 生产环境关联分支切到 `react-release`（§0.5），此后仅 `apps/react/**` 变化触发构建。产物核验：递归爬取线上 JS chunk，确认指向 `https://api.better-admin.cc` 且 `localhost:3000` 零残留。
4. 自定义域名添加 `react.better-admin.cc`，按控制台给的接入值在 DNSPod 加 CNAME，证书由平台签发。

### 2.3 上线后冒烟清单（✅ 2026-09-23 于 CF Workers 实测全绿，历史记录保留；迁 Vercel 后的复验见 §2.4）

- [x] 首页 `https://react.baiwumm.com` 200（text/html）
- [x] **SPA 深链回退**：`/settings/users`、`/org/depts`、`/playground/okr-tree`、`/sign-in` 直开全部 200 + HTML，不 404
- [x] 产物 API 地址核验：递归爬取线上全部 20 个 JS chunk——env chunk（`/assets/env-*.js`）确认指向 `https://nest.baiwumm.com`；`localhost:3000` 零残留（主包唯一一处 `localhost` 为第三方库非浏览器环境的 origin 兜底，与 API 无关）
- [x] 图标 / manifest：`favicon.ico` / `favicon.svg` / `favicon-96x96.png` / `apple-touch-icon.png` / `site.webmanifest` 全部 200 + 正确 MIME
- [x] 跨域实际请求：带 `Origin: https://react.baiwumm.com` 打线上 Nest，`Access-Control-Allow-Origin` 正确回显（未登录 401 为预期）
- [x] 浏览器走查 ✅（2026-09-23 用户完成）：演示快捷登录可用 / 写操作弹 DEMO_READONLY 提示 / 控制台无 CORS 报错 / 视觉走查

### 2.4 Vercel 迁移复验（2026-11-02 起，React / Vue 两端通用）

> 历史记录（Vercel 期间，2026-11-02 至 2026-12-12）：React / Vue 已迁至 EdgeOne 并移除 `@vercel/analytics`，下面「Web Analytics」两条不再适用，其余判据是通用口径，EdgeOne 复验见 §2.6。

- [x] 深链直开全部 200 + HTML：`/settings/users`、`/org/depts`、`/playground/okr-tree`、`/sign-in`、`/org/notices/12`（判据 `curl -o /dev/null -w "%{http_code}"`，响应头不得出现 `X-Vercel-Error: NOT_FOUND`）——2026-11-02 `07b30b0` 部署后两端实测全 200 `text/html`，无 `X-Vercel-Error`
- [x] 页面内**刷新**后仍停在原路由（本次报障现象即「首次访问可、刷新 404」）——浏览器刷新与直开深链同为硬导航 GET，落回同一份 `index.html` 后由客户端路由解析；深链直开全绿即等价通过，GUI 手感见最后一条
- [x] 真实静态文件未被 rewrites 吃掉：`/assets/index-*.js`（200 `application/javascript`）、`/favicon.svg`、`/favicon.ico`、`/apple-touch-icon.png`、`/site.webmanifest`（MIME 均正确）；未命中路径（如 `/no-such-page-xyz`）回落 `index.html` 200 交由客户端 404 页处理
- [x] 带 `Origin: https://react.baiwumm.com` 打线上 Nest 的 CORS 回显正常（域名未变，Nest 侧无需改动）——两端 `GET /api/health` 均正确回显各自 Origin
- [x] **Web Analytics 生效**：`/_vercel/insights/script.js` 两端均 200 `application/javascript`（此前为 404），线上主包内含该 script 的加载逻辑（`va.vercel-scripts.com` 端点字符串各 1 处）——`@vercel/analytics` 由 JS 运行期注入 script，故 HTML 里没有静态标签属正常
- [x] Dashboard → Analytics 面板看到真实 PV（curl 不执行 JS，需真实浏览器访问；数据入库有几分钟延迟）——2026-11-03 用户确认面板已打开且可见真实 PV
- [x] GUI 走查：快捷登录可用 / 深链刷新后状态不丢 / 控制台无报错——2026-11-03 用户验收通过

### 2.5 回滚

EdgeOne Makers 控制台回滚到上一版本（具体入口以控制台为准）。若需退回 Vercel：先从 git 历史（2026-12-12 域名迁移之前的版本）恢复 `apps/react/vercel.json` 与 `@vercel/analytics`，再按 §2.4 所列口径复验。

### 2.6 EdgeOne 迁移复验（2026-12-12 起，React / Vue 两端通用）

- [x] 深链直开全部 200 + HTML：`/settings/users`、`/org/depts`、`/playground/okr-tree`、`/sign-in`、`/org/notices/12`——2026-12-18 实测两端 5 条全 200 `text/html`（React 6265 B / Vue 9462 B，同一份 `index.html`）
- [x] 真实静态文件未被 rewrites 吃掉：`/assets/index-*.js`、`/favicon.svg`、`/favicon.ico`、`/apple-touch-icon.png`、`/site.webmanifest`（MIME 均正确）——2026-12-18 实测两端 `favicon.svg` `image/svg+xml`、`favicon.ico` `image/x-icon`、`apple-touch-icon.png` `image/png`、`site.webmanifest` `application/octet-stream`（与既有口径一致）
- [x] 产物 API 地址核验：线上 JS chunk 指向 `https://api.better-admin.cc`，`localhost:3000` 零残留——2026-12-18 递归抓取 JS chunk（React 400 个达采集上限 / Vue 134 个）`api.better-admin.cc` 命中 1 处、`localhost:3000` 零命中
- [x] 带 `Origin: https://react.better-admin.cc` / `https://vue.better-admin.cc` 打线上 Nest，CORS 回显正常——2026-12-18 `OPTIONS /api/auth/login` 两端均 204，`Access-Control-Allow-Origin` 回显各自 Origin
- [x] 构建按目录触发：只改其它目录的提交不触发构建（§0.5）——2026-12-18 由 workflow 记录证实：`7250da3e` / `8e33d11f`（仅 `apps/svelte`）未触发 deploy-react / deploy-vue / deploy-website，`b17be5c2`（含 `apps/website`）只触发 website
- [x] GUI 走查：快捷登录可用 / 深链刷新后状态不丢 / 控制台无报错——用户 2026-12-18 确认通过（`e2e-prod-smoke` 五端自动冒烟另覆盖快捷登录 / 命令面板 / 登出）

---

## 3 · Vue（腾讯云 EdgeOne Makers；2026-12-12 随域名迁移自 Vercel 迁入）

同 React **全套口径**：平台 EdgeOne Makers / Root Directory `apps/vue` / `apps/vue/edgeone.json`（同款 `rewrites` SPA 回退）/ 生产分支 `vue-release` / 部署与回滚步骤一致；域名 `https://vue.better-admin.cc`，DNSPod 侧同样是 CNAME 指向 EdgeOne 接入值。

- `VITE_API_BASE_URL`：须在 EdgeOne 项目环境变量里配 `https://api.better-admin.cc/api`（同样构建期注入，代码默认值是 localhost）。
- 冒烟清单同 React §2.3，EdgeOne 迁移复验同 React §2.6。

### 3.1 上线后冒烟清单（✅ 2026-09-23 于 CF Workers 实测全绿，历史记录保留；迁 Vercel 后复验见 React §2.4）

- [x] 首页 `https://vue.baiwumm.com` 200（text/html）
- [x] **SPA 深链回退**：`/settings/users`、`/org/depts`、`/playground/okr-tree`、`/sign-in` 直开全部 200 + HTML，不 404
- [x] 产物 API 地址核验：递归爬取线上全部 16 个 JS chunk——`/assets/api-client-*.js` 确认指向 `https://nest.baiwumm.com`，`localhost` 零命中
- [x] 图标 / manifest：`favicon.ico` / `favicon.svg` / `favicon-96x96.png` / `apple-touch-icon.png` / `site.webmanifest` 全部 200 + 正确 MIME
- [x] 跨域实际请求：带 `Origin: https://vue.baiwumm.com` 打线上 Nest，`Access-Control-Allow-Origin` 正确回显
- [x] 浏览器走查 ✅（2026-09-23 用户完成）：演示快捷登录可用 / 写操作弹 DEMO_READONLY 提示 / 控制台无 CORS 报错 / 视觉走查

---

## 4 · Next.js（Vercel）

| 项 | 值 |
| --- | --- |
| 平台 | Vercel |
| 域名 | `https://next.better-admin.cc`（`better-admin.cc` zone 托管在腾讯云 DNSPod：按 Vercel 提示加 CNAME 指向它给出的目标，形如 `<hash>.vercel-dns-<n>.com`） |
| Root Directory | `apps/next` |
| 构建 | Vercel 自动识别 Next，无需自定义命令 |

### 4.1 环境变量表（Vercel Project → Settings → Environment Variables）

| 变量 | 必填 | 取值说明 |
| --- | --- | --- |
| `DATABASE_URL` | ✅ | 6543 transaction pooler；禁带 `sslmode` |
| `DATABASE_SSL_REJECT_UNAUTHORIZED` | 建议 | 生产设 `true`，验证数据库服务端证书 |
| `DATABASE_SSL_CA_CERT` | 可选 | PEM 自定义 CA；配置后强制校验 |
| `JWT_SECRET` | ✅ | 强随机（缺失显式抛错） |
| `JWT_REFRESH_SECRET` | 建议 | 独立强随机；留空回退 `JWT_SECRET` |
| `JWT_EXPIRES_IN` / `REFRESH_EXPIRES_IN` / `REFRESH_EXPIRES_IN_SHORT` | 可省 | 默认 `1h` / `30d` / `1d` |
| `SUPABASE_URL` | ✅ | 头像上传中转 |
| `SUPABASE_SECRET_KEY` | ✅ | `sb_secret_` 前缀 |
| `DEMO_MODE` | ✅ | `true`（演示口径，行为与 Nest 同名变量一致） |
| `LOG_RETENTION_DAYS` | 可省 | 默认 30；供 GitHub Actions `clean-logs.yml`（已改手动 `workflow_dispatch` 补跑）直连库清理用 |
| `NEXT_PUBLIC_APP_NAME` / `NEXT_PUBLIC_APP_DESC` | 可省 | 浏览器可见，仅非敏感 |

### 4.2 上线后冒烟清单（✅ 2026-09-23 实测全绿，浏览器 GUI 走查由用户执行）

- [x] 首页 200（SSR 正常，32KB HTML 含品牌标识；首次请求 ~3s 属冷启动，后续 <1s）
- [x] 深链 SSR：`/settings/users`、`/settings/roles`、`/logs`、`/sign-in` 全部 200
- [x] 真实 admin 登录 200（Next 自己的 `/api/auth/login`，accessToken 正常签发）+ `GET /api/auth/me` 回显 admin
- [x] 数据接口抽样：`/api/stats/overview` 200（真实聚合）、`/api/users` / `/api/roles` / `/api/logs` 200 + 共库真实数据——⚠️ 冒烟脚本注意 **`pageSize` 白名单只收 10/20/30/40/50**，传其他值会被 `VALIDATION_ERROR` 正确拒绝（预期校验行为，非缺陷）
- [x] 演示快捷登录：`POST /api/auth/demo-login`（body `{"kind":"random"}`）200，随机演示账号签发正常——`DEMO_MODE=true` 生效
- [x] 演示只读：带 demo token `POST /api/users` → 403 `DEMO_READONLY`
- [x] 头像上传走通（Storage 中转）✅（2026-09-23 用户完成）
- [x] 无 500 / 水合报错（控制台）✅（2026-09-23 用户完成）
- [x] 防火墙限流生效（2026-10-14）：`POST /api/auth/login` 25 并发失败登录 → 20×401 + 5×429，窗口过后恢复 401（规则见 §0.3）

### 4.3 回滚

Vercel Dashboard → Deployments → 上一成功版本 → **Instant Rollback**。

---

## 5 · Nuxt（Vercel）

| 项 | 值 |
| --- | --- |
| 平台 | Vercel（Nitro node preset） |
| 域名 | `https://nuxt.better-admin.cc`（DNSPod CNAME 指向 Vercel 给出的目标，同 Next） |
| Root Directory | `apps/nuxt` |

### 5.1 环境变量表

| 变量 | 必填 | 取值说明 |
| --- | --- | --- |
| `DATABASE_URL` | ✅ | 6543 transaction pooler；禁带 `sslmode` |
| `DATABASE_SSL_REJECT_UNAUTHORIZED` | 建议 | 生产设 `true`，验证数据库服务端证书 |
| `DATABASE_SSL_CA_CERT` | 可选 | PEM 自定义 CA；配置后强制校验 |
| `JWT_SECRET` | ✅ | 强随机 |
| `JWT_REFRESH_SECRET` | 建议 | 独立强随机；留空回退 |
| `JWT_EXPIRES_IN` / `REFRESH_EXPIRES_IN` / `REFRESH_EXPIRES_IN_SHORT` | 可省 | 默认 `1h` / `30d` / `1d` |
| `SUPABASE_URL` / `SUPABASE_SECRET_KEY` | ✅ | 同 Next 口径（`sb_secret_`） |
| `SUPABASE_AVATAR_BUCKET` | 可省 | 默认 `avatars` |
| `DEMO_MODE` | ✅ | `true`（演示口径） |
| `NUXT_PUBLIC_APP_NAME` / `NUXT_PUBLIC_APP_DESC` | 可省 | 浏览器可见 |
| `NUXT_PUBLIC_API_BASE_URL` | 可省 | 默认 `/api`（同源，勿改） |

> 注意：本地该端读 `.env`（c12 不读 `.env.local`）；Vercel 上直接配置到 Environment Variables 即可。

### 5.2 上线后冒烟清单（✅ 2026-09-23 实测全绿，浏览器 GUI 走查由用户执行）

- [x] 首页 200（SPA 壳 ~10.7KB；D1 拍板 `ssr:false`，数据验证走 API）
- [x] 深链 SPA 回退：`/settings/users`、`/settings/roles`、`/logs`、`/sign-in` 全部 200
- [x] 真实 admin 登录 200（Nuxt 自己的 `/api/auth/login`，DATABASE_URL=6543 连库正常）+ `GET /api/auth/me` 回显 admin
- [x] 数据接口抽样（pageSize 用白名单值 10）：`/api/stats/overview` 真实聚合、users / logs 各 10 条、roles 6 条——共库读取正常
- [x] 演示快捷登录 200（随机演示账号）+ demo token 写请求 → 403 `DEMO_READONLY`
- [x] 头像上传走通（Storage 中转）✅（2026-09-23 用户完成）
- [x] 无 500 / 控制台报错 ✅（2026-09-23 用户完成）
- [x] 防火墙限流生效（2026-10-14）：`POST /api/auth/login` 25 并发失败登录 → 20×401 + 5×429，窗口过后恢复 401（规则见 §0.3）

> 实测备注：首次登录 ~7s 为 Vercel 冷启动 + Supavisor 6543 建连叠加，属预期；后续请求正常。

### 5.3 回滚

Vercel Instant Rollback。

---

## 6 · website 文档站（腾讯云 EdgeOne Makers 静态导出）

| 项 | 值 |
| --- | --- |
| 平台 | 腾讯云 EdgeOne Makers（静态托管，Git 集成构建） |
| 域名 | `https://www.better-admin.cc`（裸域 `better-admin.cc` 301 到 www；`better-admin.cc` zone 托管在腾讯云 DNSPod） |
| Root Directory | `apps/website` |
| 构建 | 配置在 `apps/website/edgeone.json`：Node `22.21.1`、`pnpm install --frozen-lockfile`、`pnpm build` → `out/`（`next.config.mjs` 已配 `output:'export'` 静态导出）；裸域 → www 的 301 规则也在该文件 |
| 生产分支 | `website-release`（构建按目录触发，见 §0.5） |
| 部署 | 构建产物目录 `out/`；域名绑定、回滚等具体操作以 EdgeOne Makers 控制台项目配置为准。Cloudflare Workers 时期的 `apps/website/wrangler.jsonc` 已于 2026-11-04 删除（可从 git 历史找回） |
| 环境变量 | **无服务端密钥变量**。构建期可选：`NEXT_PUBLIC_SITE_URL`（站点根地址，缺省 `https://www.better-admin.cc`）、`NEXT_PUBLIC_ICP` / `NEXT_PUBLIC_POLICE`（备案号，缺省用代码内默认值：ICP 为 `粤ICP备2023007649号-6`，公安备案号为 `粤公网安备44030002021286号`）。⚠️ 控制台若显式配置过这些变量会覆盖代码默认值，换值时两处都要看。改值后需重新构建 |

> **URL 规范（2026-12-19 复验）**：仓库内已补全站 canonical、统一内链尾斜杠、sitemap 尾斜杠；HTTP → HTTPS 301 与 HSTS 属于 EdgeOne Makers 控制台能力，不在仓库内。2026-12-19 实测 `http://www.better-admin.cc` → **301** `https://www.better-admin.cc/` 且带 `Strict-Transport-Security: max-age=31536000`；裸域 `http://better-admin.cc` 当前为「→ http://www → https://www」两跳，可后续在控制台收敛为一次 301。

> **现状（2026-11-04 线上实测）**：响应头 `Server: edgeone makers` 与 `EO-LOG-UUID`，首页 `Last-Modified` 与最近一次构建时间一致，文档页深链 200；平台迁至腾讯云 EdgeOne Makers 后，原 `wrangler.jsonc` 已于 2026-11-04 删除。

改造说明（2026-09-23，参照 react-okr-tree 站同款链路）：`output:'export'` + `trailingSlash` + `images.unoptimized`；搜索 `/api/search` 改 `force-static` + `staticGET`（构建期固化为 `out/api/search` 静态索引，前端 RootProvider `type:'static'` 浏览器本地搜索）；`robots.txt` / `sitemap.xml` 显式 `force-static` 构建期预渲染；OG 图改为 `public/og-image.png` 静态 PNG（静态托管可返回正确 `image/png`）；未命中路径回 `out/404.html`。全程无 server 运行时。CI 的 `pnpm version` 注意：website 已钉 `packageManager: pnpm@11.24.0`。

冒烟清单（✅ 2026-09-23 实测全绿，浏览器 GUI 走查由用户执行）：

- [x] 首页 200（111KB 完整 HTML）
- [x] 文档页：`/docs`、`/docs/architecture/api`、`/docs/progress/feature-matrix` 全部 200（trailingSlash 形态正常）
- [x] 搜索静态索引：`GET /api/search` 200（763KB Orama JSON），前端浏览器本地搜索
- [x] robots.txt（sitemap 指向线上域）/ sitemap.xml / og 图（真 PNG 32KB）全 200
- [x] 未命中路径 → 404 + `out/404.html` 内容（not_found_handling=404-page 生效）
- [x] favicon.ico / favicon.svg / apple-touch-icon 全 200（website 端无 site.webmanifest 且 head 未声明，N/A）
- [x] 浏览器走查 ✅（2026-09-23 用户完成）：站内搜索交互 / 深浅色 / 视觉

回滚：EdgeOne Makers 控制台回滚到上一版本（具体入口以控制台为准）。

---

## 7 · 收官：线上契约冒烟（五个前端全部上线后）

```bash
# 本地执行；CONTRACT_USER=admin，CONTRACT_PASSWORD 从 apps/nest/.env 读取（勿写进命令行历史）
cd apps/nuxt
CONTRACT_USER=admin CONTRACT_PASSWORD="$(grep -m1 '^CONTRACT_PASSWORD=' ../nest/.env | cut -d= -f2- | tr -d '"' | tr -d '\r')" \
  node scripts/contract-diff.mjs https://nuxt.better-admin.cc/api https://api.better-admin.cc/api
```

- 即台账既定的「双端契约冒烟上线后全量跑」：openapi v1.14.13 全部只读 GET（31 步）对**线上地址**做结构 diff。
- **Java 端不参与线上冒烟**：只交付代码、不部署无线上地址；其契约一致性由 CI `java` job 对 Java 实例跑 `tests/contract` 全量契约套件（77/77 操作 + 覆盖报告，2026-12-15 B1–B5 验收通过）。
- 退出码 0 = 一致（`/permissions` label 中英文为已登记既有差异，自动放行）。
- 结果记入下表：

| 项 | 结果 | 执行时间 | 备注 |
| --- | --- | --- | --- |
| 线上 contract-diff（31 步） | ✅ 退出码 0，30 OK + 1 KNOWN（`/permissions` label 中英文既有差异） | 2026-09-23 | nuxt.baiwumm.com/api vs nest.baiwumm.com/api，全部端点响应结构一致 |

### 上线收官总勾选表

| 顺序 | 端 | 部署 | 冒烟 | 回滚就绪 |
| --- | --- | --- | --- | --- |
| ①② | nest + 保活 | ☑ 2026-09-23 | ☑ 2026-09-23 全绿 | ☑ |
| ③ | react | ☑ 2026-09-23 | ☑ 2026-09-23 HTTP 层全绿 | ☑ |
| ③ | vue | ☑ 2026-09-23 | ☑ 2026-09-23 HTTP 层全绿 | ☑ |
| ③ | svelte | ☑ 2026-12-18 | ☑ 2026-12-18（§8.3 全绿 + 五端只读冒烟通过） | ☑ |
| ④ | next | ☑ 2026-09-23 | ☑ 2026-09-23 HTTP 层全绿 | ☑ |
| ④ | nuxt | ☑ 2026-09-23 | ☑ 2026-09-23 HTTP 层全绿 | ☑ |
| ⑤ | website | ☑ 2026-09-23 | ☑ 2026-09-23 HTTP 层全绿 | ☑ |
| ⑥ | 线上 contract-diff | — | ☑ 2026-09-23（退出码 0，见上方 §7 记录） | — |

> 引用：硬性规则见 [`AGENTS.md`](../AGENTS.md)（§9 环境变量、§17 部署规范）；业务真源见 [`docs/requirements.md`](./requirements.md)；UI 规范见 [`docs/ui-spec.md`](./ui-spec.md)。

---

## 8 · Svelte（腾讯云 EdgeOne Makers；2026-12-18 首次上线）

> **状态（2026-12-18 · ✅ 已上线）**：M0–M4 已全部实现（含两处键盘排序与 Playground 10 路由：9 页演示 + 1 页不支持提示），30 项可适用功能全部 ✅（Playground 保留 `react-okr-tree` 跳过备注）；PR #40 squash 合入 `main`（`f6cebf21`），`deploy-svelte.yml` 初始化 `svelte-release`，Render `CORS_ORIGINS`、EdgeOne 项目（Root `apps/svelte`、Node `24.18.0`、环境变量 `API_BASE_URL`）、DNSPod `svelte` CNAME 均已完成，`https://svelte.better-admin.cc` 已上线。首次上线修复两处部署问题：① EdgeOne 构建 `ERR_PNPM_UNSUPPORTED_ENGINE`（`jsdom@30.0.1` engines vs `22.21.1`）→ `nodeVersion` 改 `24.18.0`；② `/* → /200.html` 被当普通重写拦截静态资源致白屏（JS 返回 HTML）→ SPA fallback 与 rewrite destination 统一 `index.html`（mechanisms §53）。§8.3 冒烟已全部通过（机器验证 + 用户人工 GUI 走查 2026-12-18 确认无问题）。

| 项 | 值 |
| --- | --- |
| 平台 | 腾讯云 EdgeOne Makers（纯静态 SPA） |
| 域名 | `https://svelte.better-admin.cc`（`better-admin.cc` zone 托管在腾讯云 DNSPod：CNAME 指向 EdgeOne 给的接入值） |
| Root Directory | `apps/svelte` |
| 构建 | `apps/svelte/edgeone.json`：Node `24.18.0`（EdgeOne 预装列表内；`jsdom@30.0.1` engines 要求 `^22.22.2 \|\| ^24.15.0 \|\| >=26.0.0`，而预装 22 线最高只有 `22.21.1`，`engineStrict: true` 下首次构建报 `ERR_PNPM_UNSUPPORTED_ENGINE`，见 mechanisms §53）、`npx --yes pnpm@12.3.4 install --frozen-lockfile`、`pnpm build` → `build/` |
| 配置 | `apps/svelte/edgeone.json` 的 `rewrites: /* → /index.html`——**SPA 深链回退的唯一来源**（adapter-static fallback 产物是 `index.html`；缺它刷新任意深链即 404）。EdgeOne 只把 destination 为 `/index.html` 的这条当 SPA fallback 固定配置（先匹配静态资源、未命中才回退）；destination 写成 `/200.html` 会被当普通重写拦截全部请求，JS 也返回 HTML、页面白屏（2026-12-18 首次上线实测，见 mechanisms §53） |
| 生产分支 | `svelte-release`（构建按目录触发，见 §0.5） |

### 8.1 环境变量表（⚠️ 构建期注入）

| 变量 | 必填 | 取值说明 |
| --- | --- | --- |
| `API_BASE_URL` | ✅ | `https://api.better-admin.cc/api`——**构建前必须显式设置**：`.env.example` 与代码默认值都是 `http://localhost:3000/api`，`src/env.ts` 的 `defineEnvVars` 构建期静态内联，漏设 = 线上调本地 API 全挂 |
| `APP_NAME` / `APP_DESC` | 可省 | 默认 Better Admin 品牌名与描述 |
| `DOCS_URL` / `BLOG_URL` | 可省 | 默认 `https://www.better-admin.cc` / `https://www.baiwumm.com` |

> Svelte 端公开变量**不带前缀**（`VITE_` / `NEXT_PUBLIC_` / `NUXT_PUBLIC_` 均不适用），由 `src/env.ts` 的 `defineEnvVars` 以 `public: true` / `static: true` 声明，原因见 `AGENTS.md` §9。

### 8.2 部署步骤

1. **先改跨域**：Render 上 Nest 的 `CORS_ORIGINS` 保留原有 `https://react.better-admin.cc,https://vue.better-admin.cc`，追加 `,https://svelte.better-admin.cc`（该变量一旦设置即整体替换内置白名单，漏了则所有请求被拦）；改后重启服务确认生效。各端 `main.ts` 内置白名单已含 `localhost:5175` / `localhost:4175` 与 `https://svelte.better-admin.cc`。
2. 合入 `main` 后初始化 `svelte-release` 分支：`git push origin main:refs/heads/svelte-release`（§0.5）；当前 `main` 尚无 `apps/svelte`，不要提前创建。（已完成：2026-12-18 合入时由 `deploy-svelte.yml` 自动创建并绑定。）
3. EdgeOne Makers 新建项目：导入仓库、**Root Directory = `apps/svelte`**，构建命令 / 输出目录 / Node 版本取自 `apps/svelte/edgeone.json`；生产环境关联 `svelte-release`，**预览环境自动部署保持关闭**。
4. 项目环境变量配 `API_BASE_URL=https://api.better-admin.cc/api`（可选 `APP_NAME` / `APP_DESC` 等公开变量）。
5. 自定义域名添加 `svelte.better-admin.cc`，按控制台给出的接入值在 DNSPod 加 `svelte` CNAME（明文解析），证书由平台签发。
6. 部署完成后按 §8.3 冒烟，并复跑其余四端线上只读冒烟确认互不影响。

### 8.3 上线后冒烟清单（✅ 全部通过：机器验证 + 用户人工 GUI 走查 2026-12-18）

- [x] 首页 `/` 与 `/sign-in` 200（text/html）；真实静态文件 MIME 正确：`/favicon.svg` `image/svg+xml`、`/favicon.ico` `image/x-icon`、`/favicon-96x96.png` / `/apple-touch-icon.png` `image/png`、`/robots.txt` `text/plain`、`/_app/immutable/entry/start.*.js` `application/javascript`、`/_app/immutable/assets/*.css` `text/css`；`/site.webmanifest` 返回 `application/octet-stream`（446B JSON，与 React / Vue 线上一致，属平台对 `.webmanifest` 的固定行为）
- [x] **SPA 深链回退**：`/sign-in`、`/settings/users`、`/settings/roles`、`/account`、`/org/chart`、`/does-not-exist`、`/playground/okr-tree`、`/playground/theme-switch-animation`、`/404` 直开全部 200 + `text/html`（4251B 同一 shell，`/index.html` fallback 生效）
- [x] 产物 API 地址核验：从首页递归爬取 `/_app/` 全量 chunk 2355 个文件（2345 JS + 9 CSS，4.28 MB），`https://api.better-admin.cc/api` 命中，`localhost:3000` 零残留
- [x] 带 `Origin: https://svelte.better-admin.cc` 打线上 Nest，`OPTIONS /api/auth/login` 返回 204 且 `Access-Control-Allow-Origin: https://svelte.better-admin.cc`（React / Vue 来源同验通过）
- [x] 登录链路：演示快捷登录（管理员 / 随机用户）、会话恢复、刷新轮换、登出回登录页；写操作返回 403 `DEMO_READONLY` 并本地化 toast 提示 —— 管理员快捷登录、路由守卫跳转、登出确认回登录页由 `e2e-prod-smoke` 的 Svelte 用例硬断言通过；随机用户、会话恢复、刷新轮换与 403 toast 经用户人工 GUI 走查通过（2026-12-18）
- [x] 主题切换（页头主题模式 → 深色）与中英切换生效、刷新保持；控制台无 CORS / 页面报错 —— 命令面板切深色由 `e2e-prod-smoke` 硬断言通过；页头主题、中英切换与刷新保持经用户人工 GUI 走查通过（2026-12-18）
- [x] Playground 10 路由直开 200：9 页演示可交互（代码块高亮 / 复制、Number Flow、Animated Counter、Fluid Orb、Grid Reveal、Matrix Orb、GitHub Activity、Loaders、Theme Switch Animation 蒙版切换与反向模式），`/playground/okr-tree` 保留菜单与路径并展示「当前插件 react-okr-tree 不支持 Svelte」提示（英文提示同步切换）—— 10 路由直开 200 + HTML 已实测；页内交互经用户人工 GUI 走查通过（2026-12-18）
- [x] 键盘排序：多标签栏与用户页列设置支持空格 / 回车拾起、方向键移动、空格 / 回车放下、Esc 还原；列设置 Esc 不关闭 Popover —— 用户人工 GUI 走查通过（2026-12-18）
- [x] 线上只读冒烟 workflow（`.github/workflows/e2e-prod-smoke.yml`，已包含 `svelte` 目标）五端单次运行通过（run 50236324537：`5 passed (1.9m)`）
- [x] 原有四端线上只读冒烟复跑通过（同上一次运行，react / vue / next / nuxt 四目标均通过）

### 8.4 回滚

EdgeOne Makers 控制台回滚到上一版本（具体入口以控制台为准）；若需整体撤销，revert 阶段三合入提交并重新触发 `deploy-svelte.yml`（或控制台回滚），同时按需从 Render `CORS_ORIGINS` 移除 Svelte 域名。

## 9 · 数据备份与恢复（2026-12-19 补）

> 本节为**运维口径**，不改变应用代码。线上所有应用共用一个 Supabase PostgreSQL 库，代码回滚不代表数据可回滚。

### 9.1 现状与责任人

- 备份能力取决于 Supabase 项目计划：Free 层通常只有有限的每日备份 / 无 PITR；Pro 及以上才提供可配置的自动备份与 Point-in-Time Recovery。**以控制台 Database → Backups 实际显示为准**，不要按文档假设。
- 责任人：项目所有者（Supabase Organization Owner）负责确认计划层级、开启备份并每季度做一次恢复演练；应用侧不持有数据库超级权限。
- 可接受丢失窗口：演示环境建议 ≤ 24h；若后续承载真实业务，必须升级到带 PITR 的计划并重新评估 RPO/RTO。

### 9.2 迁移 / 批量脚本前的最低动作

1. 在 Supabase 控制台确认最近一次自动备份成功，或手动创建一个 on-demand backup。
2. 记录当前 `drizzle` 迁移版本（`select * from drizzle.__drizzle_migrations order by created_at desc limit 3;`）与本次将执行的迁移文件名。
3. 对将发生结构 / 批量数据变更的表做行数快照（`users` / `roles` / `role_menus` / `menus` / `notices` / `notice_scopes`），便于恢复后核对。
4. 迁移脚本只允许走 `pnpm db:migrate`（journal 幂等），不要手工执行半套 SQL；一次性脚本（`migrate-menus-*`、`demo-reset`）先在小库或 e2e schema 演练。

### 9.3 恢复步骤（Supabase 控制台）

1. 停止写入入口：Render 暂停 Nest 服务，Vercel / EdgeOne 可先切到维护页或回滚前端版本，避免恢复期间继续写库。
2. 在 Supabase Database → Backups 选择目标时间点执行恢复（PITR）或选择备份恢复；**恢复会覆盖当前库**，恢复前先确认是否需要把当前库导出留档。
3. 恢复完成后核对 9.2 的行数快照与迁移版本；若迁移版本落后于代码，按 `apps/nest` 的 `drizzle/` 顺序补跑。
4. 重新启动 Nest，跑 `GET /api/health` 与登录 / 列表只读冒烟；再逐端恢复前端流量。
5. 演示数据若被误重置，可按 `pnpm db:seed` + `pnpm db:demo-reset` 重建（注意：seed 对已存在的 admin 不会覆盖密码）。

### 9.4 定期演练

- 每季度至少一次：在独立 Supabase 项目（或本地 PostgreSQL）用最近备份恢复，跑 `pnpm db:migrate` + 只读冒烟，记录实际 RTO。
- 演练结果写入 `docs/progress.md` 新条目；未演练前不要把「已有备份」当成「可恢复」。
