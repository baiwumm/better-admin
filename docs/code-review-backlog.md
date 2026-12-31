# 代码审查 Backlog：行为级未修项（2026-09-06 审查）

> 2026-09-06 只读审查的**属性级问题（性能 P1/P2 + 无障碍 P1/P2）已全部修复**并入库，记录见 `progress.md` 当日条目。
> 本文件保留**行为级**项与属性级不可行项——修复涉及交互逻辑变更（违反「功能不变」约束），需单独决策评估。
> **2026-09-12 经用户拍板执行一批键盘可达性修复（#1 / #2 / #4），#5 经核实四端行为已一致销项**，状态见各条。

## 【2026-12-30 审计修复批次】

- ✅ **用户角色分配越权与并发一致性（2026-12-31 验收完成）**：`POST /users` / `PUT /users/{id}` 已在 Nest / Java / Next / Nuxt 事务内锁定用户与角色，非超管只能授予自身权限子集，禁止授予或撤销 `super_admin`，统一返回 `403 ROLE_ASSIGNMENT_FORBIDDEN`；五前端与 OpenAPI v1.14.11 已同步。已验证：Nest e2e 84/84、Java verify 30/30、Next 260 / Nuxt 211 单测、五端构建、四后端 49/49 核心契约场景，以及干净数据库上的四后端全量契约 **223/223**。
- ✅ **`tests` 的 `test:contract` 脚本参数失效（2026-12-30 修复）**：原脚本使用 Vitest 4 已不支持的 `--include`，现改为 `vitest run contract`；223/223 全量契约复跑通过。

## 【2026-12-19 审计修复批次】

> 本批修复见 `docs/progress.md` 2026-12-19 条目与 PR #45 / #46。以下只保留**仍未做 / 需决策**的残余项。

- ⬜ **refresh token 家族与重用检测**：当前 `refresh_tokens` 只存单令牌哈希，轮换时删旧插新；检测到旧令牌重放只返回 401，不撤销同一家族的其他令牌，也不 bump `token_version`。需要 Schema 增 `family_id`（迁移 + Nest/Java 写入/轮换/重放处理）并补契约用例，改动面较大，单独立项。
- ⬜ **契约 `info.version` 手工副本未同步（当前真源 v1.14.13，多处仍写 v1.14.10）**：`openapi.yaml` 经 v1.14.11 / v1.14.12 / v1.14.13 升版后，手工硬编码版本号未跟随更新。涉及 `apps/nest/src/main.ts:75` `.setVersion('1.14.10')`（`apps/nest/docs/openapi-design.md` 要求运行时 `/docs-json` `info.version` 与 `openapi.yaml` 同步，改此行会触发 Render Nest 重新部署，故本次上线未顺手改）、`AGENTS.md` §19「现行 v1.14.10」、`apps/nest/README.md:7`、`apps/java/README.md:3`、`apps/website/content/progress/roadmap.mdx:14`、`apps/website/content/architecture/api.mdx:82`、`apps/website/components/docs/diagrams.tsx:959`。纯文档元数据，无路径 / Schema / 运行时业务行为差异；建议下一次改契约或发版时统一刷新，或把 README / AGENTS 改为指向真源不再写死版本号。
- ✅ **`role_menus.permissions` 授权边界（2026-12-19 修复）**：线上数据核查确认 `sys_admin` / `dept_manager` / `hr_specialist` 均持有 `GRANT` 且非超管，存在「通过 API 授出菜单未声明位」的真实提权路径。Nest / Java / Next / Nuxt 的 `PUT /roles/{id}/menus` 现同时校验「`⊆ menu.permissions`」与「非超管 `⊆ 操作者自身 permissions`」，并禁止非超管写全量位；契约测试补「受限 GRANT 管理员不能授出 DELETE / GRANT，范围内 SEARCH 可成功」。
- ⬜ **`skills-lock.json` 与 `.agents/skills` 不一致**：锁文件 17 条、实际 20 个目录，缺 `domain-modeling` / `pnpm` / `web-design-guidelines`。三个目录均被跟踪；需要 `skills` CLI 重新生成锁文件（含正确 source/commit/hash），本轮未猜测来源。
- ⬜ **`docs/launch-audit.md` 仍在 `docs/` 根目录**：文件头已标「已归档只读」，runbook 原先把它当待办入口（本轮已改指 `code-review-backlog.md`）。移动进 `docs/archive/` 会牵动约 40 处引用，保留为「根目录归档例外」，待一次文档链接批量整理时处理。
- ✅ **Next 公告页直开回归测试（2026-12-19 补）**：`tests/e2e/smoke.spec.ts` 新增「登录后 `page.goto('/org/notices')` / `/my-notices`，断言 200、表格可见、无 `__next_error__`」；本地 CI `e2e-smoke` 与手动 `e2e-prod-smoke` 共用该 spec，五端都会跑。
- ✅ **React / Vue / Svelte 的 EdgeOne 安全响应头与缓存策略（2026-12-31 上线并复验通过）**：三端 `edgeone.json` 已通过官方支持的 `headers` 下发基础安全头、CSP Report-Only、HTML/默认 `no-cache` 与哈希资源一年 immutable；Svelte 使用独立的 `/_app/immutable/*` 目录。已随 PR #54（squash `6b090b19`）上线，`react-release` / `vue-release` / `svelte-release` 均已指向 `6b090b19`，线上深链 HTML、安全头、CSP 与哈希 / 未哈希资源缓存实测 33/33 全通过，明细见 `docs/progress.md` 当日合并上线条目。
- ✅ **website 的 EdgeOne 安全响应头（2026-12-31 配置入库）**：`apps/website/edgeone.json` 新增 `headers` 下发 `X-Content-Type-Options` / `X-Frame-Options` / `Referrer-Policy` / `Permissions-Policy` 与 CSP Report-Only（`connect-src 'self'`），与既有 `redirects` 裸域 301 并存，无需再改控制台。缓存按文档站单独评估：`/*` 不覆盖 `Cache-Control`（保留 Makers 默认的 HTML `max-age=0` 重验证），仅 `/_next/static/*` 设 `public, max-age=31536000, immutable`。线上生效与复验结果见 `docs/progress.md` 合并上线记录。
- ✅ **Java 本机验证（2026-12-30 补）**：已在临时目录搭建 JDK 25 与 PostgreSQL 17.6 测试环境，`./mvnw verify` 30/30 通过，Java 目标纳入四后端契约套件验收；后续复跑仍按 `apps/java/README.md` 安装 JDK 25。

## 【已修复】2026-09-12 批次

1. ✅ **#1 标签关闭热区键盘关闭**（react / next / vue 三端）：关闭 span 补 `tabIndex={0}` +
   Enter / Space 关闭（`stopPropagation` 隔离外层 react-aria Button 键盘 press，防误切页）+
   focus-visible 焦点环（react / next 用 `ring-focus`，vue 用 `ring-accented`，对齐各自技术栈焦点惯例）。
2. ✅ **#2 组织树键盘拖拽**（react / next）：dept-tree 拖拽把手本就可聚焦且把手内无子交互元素
   （与列设置手柄同构），直接复用 KeyboardSensor 先例（`data-table-view-options`）+
   `sortableKeyboardCoordinates`——把手聚焦后 Space / Enter 拾起、方向键移动、Space / Enter 落下、
   Esc 取消。**Vue 端 sortablejs 无键盘能力，与标签键盘排序同性质，记为已知差异**（见 feature-matrix）。
3. ✅ **#4 标签菜单键盘入口**（react / next / vue）：Shift+F10 对聚焦标签打开右键菜单——
   react / next 把既有状态驱动菜单拆出 `openContextMenuAt(x, y, path)`，以标签元素中心为锚打开；
   vue 端 reka ContextMenu 无受控 open，经合成派发 contextmenu 事件走「标签 →
   `@contextmenu.capture` 记录目标 → ContextMenuTrigger」同一条原生冒泡链路（浏览器冒烟若发现
   reka 拒绝合成事件则回退为记已知差异）。

## 【已修复】2026-09-14

1. ✅ **菜单声明 0 位的页面对普通角色不可见**（nest / next / nuxt 三处服务端，Playground Phase A 发现、
   用户拍板根治）：`buildAllowedMenuIds` 原带 `role_menus.permissions != 0` 过滤，而四端授权抽屉勾选
   菜单写入的是菜单声明位（`node.permissions || "0"`），导致 0 位纯展示页（异常页 / 演示场）即使在
   角色管理中勾选也不可见。修复为**「有 role_menus 关联记录即可见」**（与 `database-design.md` §1.5
   步骤 2 原设计一致，实现层的 `!= 0` 属偏离）：三端同款删除该过滤；安全前提已核实——四端授权抽屉的
   载荷只含勾选节点（React / Next `isNodeSelected`、Vue / Nuxt `use-grant-tree` 同口径），未勾选项不产生
   记录。Playground 页面随之回到 0 位（脚本与库已同步），异常页三子页无需改库即修复。

## 【已修复】2026-11-04

1. ✅ **website 四条 lint 告警清零**（2026-11-03 website 首次接入 lint 时暴露；2026-11-04 修复，提交 `fix(website): 清理既有 lint 告警`）：
   - `components/background/light-ray.tsx` 两处 `no-console`：核实为 WebGL 渲染失败 / 清理异常的运行时上报（**非调试残留**），故保留 `console.warn`，加 `eslint-disable-next-line no-console` 与原因注释——渲染失败后不再调度下一帧、清理异常仅在卸载时触发，均只输出一次，**不静默吞错**。
   - `components/landing/footer.tsx:71` 版权行 `© {year} Better Admin` 由原生 `<a href="/">` 改为 `next/link` 的 `Link`，样式与跳转行为不变。
   - `components/motion/tilt-card.tsx:72` 按 `react/jsx-sort-props`（callbacksLast + reservedFirst + 字母序）调整 props 顺序为 `ref` → `className` → `style` → `onMouseLeave` → `onMouseMove`，行为不变。
   - 复跑 `pnpm run lint` 达 **0 error 0 warning**；typecheck / test / build 全通过。
2. ✅ **#6 command-menu Esc 关闭（四端，2026-11-04 修复）**：根因是 React / Next 只在
   `SearchField.Input` 的 `onKeyDown` 里处理 Esc——react-aria 的 `useSearchField` 在输入框有内容时
   会先清空文本并拦截冒泡（表现为按两次 Esc 才关），焦点移到结果列表项后则没有应用层监听。
   修复：抽出纯函数 `isOverlayEscapeKey`（排除输入法组合中）并在面板主体 `onKeyDownCapture`
   统一关闭（捕获阶段先于库内处理、仅面板子树内触发，不误关其它浮层），输入框处的 Esc 分支删除；
   React / Next 各补一条单测。Vue / Nuxt 的 Esc 关闭本就由 Nuxt UI 官方能力提供
   （`UDashboardSearch` → `UModal` → reka-ui `DismissableLayer` 在 window 级监听且仅最高层浮层响应），
   本次显式绑定 `v-model:open` 让开合状态归布局层所有、行为可观测，组件行为不变。
3. ✅ **全局路由进度条无 role/aria（四端，2026-11-04 修复）**：不复用 `@bprogress` 运行时注入的 DOM，
   改为在其外层挂独立的 `role="status"` + `aria-live="polite"` + `aria-atomic="true"` + `sr-only`
   播报容器（react / next 在 Progress Provider 内，vue / nuxt 在 progress-provider.vue 内）：
   只在进度展示态边沿写入 `common.loading` 文案，空闲时为空内容（首帧无文本 → 无噪音；状态机已合并
   并发请求 / 路由过渡，活跃期间不反复翻转 → 不重复播报）。
4. ✅ **`@vercel/analytics` 的 `vue-router` peer 不匹配（2026-11-04 解决）**：npm 上仅 canary 版本把
   peer 放宽到 `^4 || ^5`，稳定版 `2.0.1` 仍为 `^4`（四端精确锁版一致）；不升 canary（§15 锁版本），
   改在 `apps/vue/pnpm-workspace.yaml` 加 `peerDependencyRules.allowedVersions`
   （`'@vercel/analytics>vue-router': '^5'`）抑制误报，**随上游 peer 更新移除本条**。取舍理由：
   四端版本一致、无重复 `vue-router` 实例（实际只有 5.3.1 一份）、`analytics-pageview.test.ts`
   已在 v5 下守卫上报语义；升级到 pre-release 的风险与收益不成比例。

## 【状态与风险处置】2026-12 全库审计剩余项

> 审计修复阶段已收尾，原始报告与修复台账已归档；以下是当前唯一状态真源。状态：⬜ 待确认 ｜ ✅ 已销项 ｜ ⏭ 接受风险 / 暂缓。

| 编号 | 类型 | 问题 | 需要确认的点 | 状态 |
| --- | --- | --- | --- | --- |
| M-6（②③） | 部分子项 | proxy 加短 TTL 缓存、`refresh()` 换轻量查询 | 保持现状，避免菜单权限可见性延迟 | ⏭ |
| M-12 | 整条待确认 | 已读 / 未读名单每次请求全量装载后内存分页 | 暂缓，组织规模扩大前再评估 SQL 下推 | ⏭ |
| M-13 | 整条待确认 | 发布范围解析逐部门递归 CTE | 暂缓，高风险重写需充分等价性验证 | ⏭ |
| M-24 | 整条待确认 | loaders 演示墙主线程逐帧 SVG 插值 | 接受现状，保持 vendor 一致 | ⏭ |
| L-3（helmet） | 部分子项 | Nest 未挂 helmet | 已引入 `helmet` 并配置 CSP nonce | ✅ |
| L-6a | 部分子项 | 换头像跨扩展名时旧 Storage 对象不清理 | 三端已在新对象落库后尽力删除旧对象 | ✅ |
| L-6b | 部分子项 | 头像超限的三端状态码与错误码不一致 | 契约 v1.14.5 统一 413 `AVATAR_FILE_TOO_LARGE` | ✅ |
| L-38 | 整条风险接受 | fluid-orb 无 `webglcontextlost` 处理 | 保持现状，接受上下文丢失后无法自动恢复风险 | ⏭ |
| L-40 | 整条待确认 | Vue / Nuxt 端 playground 格式体系分叉 | Nuxt 已补 Prettier 配置与依赖 | ✅ |
| L-41 | 整条待确认 | React 与 Next 三处依赖版本漂移、锁版方式不一致 | 三处依赖已对齐并锁定相同版本 | ✅ |
| L-43（部分） | 部分子项 | Nuxt 的 `SUPABASE_AVATAR_BUCKET` 无代码读取 | 已接入环境变量，缺省 `avatars` | ✅ |
| I-1 | 整条待确认 | 超长文件与函数拆分 | 暂缓，纯结构重构收益不足 | ⏭ |
| I-7 | 整条待确认 | CI 矩阵逐 job 独立 install | 保持现状，步骤级并行与失败隔离更有价值 | ⏭ |
| E-2（加固） | 补充发现 | 测试应用可能落到 Fetch 禁止端口 | 已增加禁止端口检测与换端口重试 | ✅ |
| E-3 | 补充发现 | Nest e2e 首个文件的 worker 偶发启动即退出 | 暂缓排查，CI Linux 稳定 | ⏭ |

## 【暂缓 / 备案】
- ✅ **website 四条既有 lint 告警（2026-11-04 已修复，见上方「【已修复】2026-11-04」）**（2026-11-03 website 首次接入 lint 时暴露，
  详见 progress.md 当日「Next / Website 接入 Vitest 与 lint」条目）：
  `components/background/light-ray.tsx:356/:386` 两处 `no-console`（调试输出）、
  `components/landing/footer.tsx:71` 用原生 `<a>` 跳 `/`（`@next/next/no-html-link-for-pages`，
  应改 `next/link`）、`components/motion/tilt-card.tsx:72` `jsx-sort-props`（回调须排在其他 props 之后）。
  均不影响构建与运行，待顺手批次统一修。

- **`phone` 空串语义：Nest 返回 400 vs Next / Nuxt 归一为「清空」**（2026-09-22 复核后**备案不修**，审计台账 #27）：`apps/nest/src/account/dto/account.dto.ts:31-36` 对 `phone` 只有 `@IsOptional` + `@Matches(/^1[3-9]\d{9}$/)`，空串既非 undefined 也非 null、正则不放行 ⇒ **400**；而 Next `app/api/account/profile/route.ts:43-49` 与 Nuxt `server/api/account/profile.put.ts:24-29` 都把「非空字符串以外」归一为 `null`（即**清空**）。**为何不算缺陷**：① 分歧只存在于「Nest vs 两个独立全栈端」，Next 与 Nuxt 之间写法一致，不是某端漏改；② 四端前端提交前均已把空串转 `null`（`react profile-form-card.tsx:75`、`next :77`、`vue ProfileFormCard.vue:50/77`、`nuxt :48/75`），界面永远发不出 `""`，只有非 UI 客户端会撞到；③ 要对齐只能改 Nest（契约级行为变更，牵动 React / Vue 的错误提示与 i18n 文案），代价大于收益。**将来若真要修，方向是 Nest 接受「空串=清空」，而不是让两端去学 400。**

- **Nest 端 e2e / 单测基建缺失**（2026-09-17 Phase 0 任务 A 发现）——**✅ e2e 已落地（2026-09-25，用户拍板 vitest + Supabase 同库 e2e schema 隔离）**：`apps/nest` 补齐 vitest + @nestjs/testing 与 `pnpm test`（31 用例：认证链路 / RBAC 聚合 / super_admin 双重保护 / 演示只读守卫 / 密码策略 / 基线冒烟），测试自行在共享库内建删 e2e schema 隔离（机制与四个坑见 `mechanisms.md` §42），CI 由 `ci.yml` 独立 `nest-e2e` job 承接（job 内自托管 TLS postgres 容器，不依赖任何 secret；初版方案的 `TEST_DATABASE_URL` secret 改判容器方案后从未实际创建）。落地详情见 `progress.md` 2026-09-25 条目。**遗留**：service 层单测（@nestjs/testing mock 依赖形态）仍未建，待有真实需要再立项。
- **#3 自绘树 role=tree/treeitem 语义**（react / next）：**暂缓**——完整可用需配套 roving tabindex
  与方向键漫游（APG tree 模式），自绘树改动量大；只加属性不加键导会让读屏器产生错误预期。
  Vue 端 UTree（reka）已自带 tree 语义与键盘导航，天然合规。待 a11y 需求出现或组件库提供
  Tree 原语后单独立项。
- ✅ **#6 command-menu 输入框拦截 Escape（2026-11-04 已修复，见上方「【已修复】2026-11-04」第 2 条）**：维持备案（避免双击 Esc 的既定行为；vue 端
  UDashboardSearch 口径不同，接受）。
- ✅ **属性级不可行——全局路由进度条无 role/aria（2026-11-04 已修复，见上方「【已修复】2026-11-04」第 3 条）**：三端 DOM 均由 `@bprogress` 库运行时注入
  （vue 端同为 `@bprogress/vue`，此前「vue 自研 DOM 可先行」的判断有误），项目侧无可挂容器；
  需库支持（如透传 props）或升级库版本后重估。react progress-provider.tsx / next providers.tsx /
  vue progress-bridge.vue。

## 【销项】

- ~~#5 avatar-crop-dialog 禁用 Esc 关闭~~：2026-09-12 核实**四端行为已一致**——react / next 显式
  禁用 Esc，vue 端 `UModal :dismissible="false"` 同款禁 Esc + 禁遮罩点击（取消按钮兜底），无需改动。
