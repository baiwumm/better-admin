# Better Admin 全库代码审计报告（2026-12-03 ～ 12-04）

> **📦 已归档（2026-12-05）**：本文为 2026-12-03 审计时点的只读快照，保留当时的问题与建议原文；实施记录见 [`code-audit-fixes-2026-12.md`](code-audit-fixes-2026-12.md)，剩余项当前状态见 [`code-review-backlog.md`](../code-review-backlog.md)。
> **性质**：只读审计。未修改任何源码、配置或数据库；本文所有建议均未实施。
> **基线**：`main` @ `e9a1e90`（v1.2.3），六端约 19.5 万行源码（1421 个源码文件）。
> **口径**：以「保持现有外部行为与业务语义不变」为前提；修复必然改变可观测行为的发现，均在「行为变更」字段标注为「是」，需你决策后再动。
> **追溯**：各范围的完整子报告（含逐文件覆盖清单）保存在 `.zcode/audit/{AUTH,RBAC,BIZ,DATA,RN-INFRA,RN-FEAT,VN-ALL,PG,ENG}.md`（本地目录，不入库）。

---

## 0. 结论速览

| 级别 | 条数 | 含义 |
| --- | --- | --- |
| **严重** | 2 | 常规用户路径必现，核心功能崩溃或整体不可用，线上演示站可直接复现 |
| **高** | 7 | 明确缺陷或显著性能问题；或 Nest 已修复 / 优化而 Next / Nuxt 未同步；或结构性风险敞口 |
| **中** | 28 | 并发 / 边界 / 特定规模 / 非 UI 客户端才触发，或三端实现漂移造成可观测差异 |
| **低** | 50 | 防御性缺失、小型优化点，对运行几乎无影响 |
| **建议** | 9 | 结构与可维护性的改进方向 |

**没有发现**安全绕过、密钥泄露、SQL 注入、越权（IDOR）级别的漏洞。安全基本面扎实：所有动态 SQL 参数化、排序列有白名单、富文本渲染四端统一经 DOMPurify、密码哈希与会话吊销三端一致且在事务内、500 响应不泄露内部细节、前端类型逃逸（`any` / `@ts-ignore`）几乎为零。数据正确性方面的问题只有两处且有条件：H-6（并发下重复或丢失通知）与 M-10（撤回后的状态机缺口）。

**问题的主要来源不是单点疏忽，而是「同一逻辑多份手写」**。96 条中约 30 条可直接归入以下两类（清单见附录 B），且**严重与高级别的 9 条里有 7 条**源于此：

- **跨端漂移**——Nest 修了 / 优化了，Next / Nuxt 没跟（refresh token jti、已读率批量统计、`$onUpdate`、入参校验口径）；或 React 基准改了，Next 没跟（定时发布时区转换、滚动加载、筛选幂等、标签治理豁免、错误文案本地化）。本次 S-2 与 H-1 ～ H-5 都是这个成因。
- **多端各写一遍**——范围解析、位掩码校验、错误映射、确定性随机数等纯函数在 3～8 处手抄，规则演化时需要人肉同步；同一个缺陷也会被原样复制到多端（S-1、H-6）。

### 优先处理顺序（建议）

1. **S-1**（React / Vue / Nuxt，崩溃）与 **S-2**（Next，功能不可用）——改动都很小：S-1 三端各改一处查询键，S-2 移植一个约 15 行的转换函数。建议先出补丁版本。
2. **H-1 ～ H-5**——都有现成的参照实现（H-1、H-2、H-5 参照 Nest，H-3、H-4 参照 React 基准），平移即可。
3. **H-6**（定时发布竞态）与 **H-7**（服务端零测试）——前者需加条件更新与事务；后者是 H-1、H-2、H-5 反复发生的根因（前端那几条的根因见 I-5、I-6）。
4. 「中」里的性能项（M-6、M-12、M-13）与刷库项（M-5）在演示站流量增长前处理。

---

## 1. 审计范围与方法

### 1.1 分工

| 范围 | 覆盖 | 方法 |
| --- | --- | --- |
| AUTH | 认证 / 会话 / 账户 / 限流 / 全局过滤器与拦截器 / 应用引导 | Nest · Next · Nuxt 三端横向对比 |
| RBAC | 用户 / 角色 / 菜单 / 权限 | 三端横向对比 + 契约对照 |
| BIZ | 通知 / 组织（部门 · 岗位 · 通讯录）/ 字典 / 日志 / 统计 | 三端横向对比 + 设计文档对照 |
| DATA | 三端 Schema · relations · 迁移 · 连接池 · seed · 运维脚本 · e2e 基建 · OpenAPI 契约 | 逐表字段级 diff + 10 个关键接口契约抽查 |
| RN-INFRA | React + Next 前端基础设施（layouts / components / lib / stores / hooks / 路由 / 样式 / i18n） | 同构 diff + 深读 |
| RN-FEAT | React + Next 业务页面（10 个 feature 目录） | 同构 diff + 深读 |
| VN-ALL | Vue + Nuxt 前端全量（不含 playground）+ Nuxt 特有层 | 同构 diff + 与 React 基准行为对齐抽查 |
| PG | Playground 演示场四端 10 个子页 | 资源释放配对矩阵 + 动画策略对比 |
| ENG | website / CI / 构建配置 / 脚本 / 依赖 / 环境变量 | 六端配置对照 + 依赖与环境变量双向核对 |
| 主审 | 全库横切扫描 + 对全部「严重 / 高」读源码复核 | 空块、资源配对、超长函数、测试分布、同构度量化 |

### 1.2 复核与实证

- 全部 2 条「严重」与 7 条「高」均由主审重新读源码确认，其中 **S-1 使用依赖本体（`@tanstack/query-core` 5.107.1 与 5.102.8）做了最小复现**，**S-2 / H-1 ～ H-5 逐行核对了三端代码**。
- 复核中对子报告的更正见附录 C（影响面扩大 1 处、后果加重 1 处、事实更正 4 处、定级调整 6 条）。
- 每条发现标注**置信度**：「已验证」= 代码路径读全；「较可能」= 关键链路读全但运行时条件未实测。

### 1.3 严重程度定义

| 级别 | 判定标准 |
| --- | --- |
| 严重 | 已验证 + 常规用户路径必现（无需特殊数据或并发）+ 后果为崩溃 / 功能不可用 / 数据错误，且线上用户可触发 |
| 高 | 已验证的明确缺陷，但需特定条件触发（并发、边界、特定规模）；或后果较轻的必现问题；或显著性能问题；或直接导致跨端漂移的结构性缺口 |
| 中 | 并发 / 边界 / 非 UI 客户端 / 大数据量才显现的缺陷；可控的资源问题；明显的低效查询；三端漂移造成的可观测差异 |
| 低 | 防御性缺失、小型优化点，对运行几乎无影响 |
| 建议 | 结构 / 可维护性 / 工具链的改进方向 |

---

## 2. 八类审计维度总体结论

| 维度 | 结论 | 主要发现 |
| --- | --- | --- |
| 代码缺陷风险 | **发现** 2 严重 + 5 高 + 8 中 | S-1、S-2、H-1、H-3、H-4、H-5、H-6、M-1、M-7、M-10、M-11、M-14、M-15、M-18、M-20 |
| 性能瓶颈 | **发现** 1 高 + 9 中 | H-2、M-6、M-8、M-12、M-13、M-16、M-21、M-24、M-25 |
| 资源使用 | **未发现泄漏类问题**；仅有防御性与慢增长项 | L-1、L-3、L-6、L-22、L-24、L-25、L-32、L-38 |
| 重复逻辑 | **发现**：跨端手抄与同端内重复普遍存在 | M-1、M-22、M-23（根因见 I-2、I-6）、L-27、L-39、L-48 |
| 错误处理 | **发现** 2 高 + 5 中 + 若干低 | H-5、H-6、M-4、M-5、M-15、M-17、M-19、L-5、L-20、L-26、L-37 |
| 可维护性 | **发现**：死代码、注释过时、类型逃逸量少且集中 | M-14、M-23、L-9、L-13、L-14、L-30、L-42、L-50 |
| 结构合理性 | **未发现结构性问题** | 三端分层一致、无循环依赖、website 静态导出设计成立；仅 H-7（测试结构）与 M-26 ～ M-28（CI） |
| 可优化点 | **发现** 若干不影响行为的简化 | I-3、I-4、L-11、L-13、M-16 |

### 各维度「检查过且未发现问题」的子项

- **缺陷风险**：越权（IDOR）——公告详情三端均有可见性校验、站内信严格限定 `recipient_id`、管理接口全部挂权限位；注入——动态值全部走 Drizzle 参数化，数组插值经源码确认为参数展开，排序列三端均有 `SORTABLE` 白名单；BigInt 位掩码（`-1n` 全量位、越界位拒绝）三端逐字一致；分页钳制三端一致（`pageSize ∈ {10,20,30,40,50}`，非法值 400）；`super_admin` 双重保护三端一致；重置密码 / 停用 / 删除用户均在同一事务内吊销 refresh token；三端返回体均不含 `password_hash`。
- **性能**：keep-alive 实例池有上限（`MAX_POOL_SIZE = 10` + LRU，`MAX_OPEN_TABS = 16`）；列表全部服务端分页（≤ 50 行 / 页），无需虚拟化；角色 / 用户列表回填为整页批量查询；树构建与列定义均有 `useMemo` / `computed`。
- **资源使用**：四端前端的定时器、事件监听、`ResizeObserver` / `IntersectionObserver` / `MutationObserver`、rAF、`URL.createObjectURL`、WebGL 资源**创建 / 释放全部配对**（含出错与提前返回路径）；keep-alive 失活语义四端成立（React `<Activity mode="hidden">` 清理 effects，Vue `<KeepAlive>` detach DOM）；`@nestjs/throttler` 内存存储有 60 秒空闲清扫；Nest 两个 cron 任务分批删除、异常不吞；三端连接池参数齐备且 `prepare: false`（事务池）正确。
- **可维护性**：全库 `@ts-ignore` 0 处、`TODO / FIXME` 0 处；`eslint-disable` 共 20 处且均带理由；前端 `any` 0 处（Vue 端仅注释提及）；调试用 `console.log` 仅存在于脚本与 4 处有注释的 `console.debug`。
- **结构合理性**：Nest controller 薄、service 持业务，Next / Nuxt route 层做校验与信封、service 持业务，与 Nest 逐层对位；Nuxt 插件依赖顺序无环；website 的 `/api/search` 以 `force-static` 固化为静态 JSON，在纯静态托管上成立；`diagrams.tsx`（1131 行）为服务端组件，不进客户端 bundle；`release.yml` 的 tag ↔ version 校验与 main 分支双闸先于 Release 创建。
- **安全专项**：全部 `dangerouslySetInnerHTML` / `v-html` 渲染点（通知正文 12 处）均经 `sanitizeNoticeHtml`，四端 DOMPurify 配置逐字一致；JSON-LD 对 `<` 全量转义；Prism 高亮输出走 React 元素 / 模板插值，无 HTML 注入面；真实密钥未入库，`.env.example` 无真实值，前端可见变量前缀全部合规；CI Action 全部以 commit SHA 固定。

---

## 3. 严重

### S-1 用户表单与公告表单共用查询键但数据形态不同——先后打开导致公告表单渲染崩溃（React / Vue / Nuxt）

- **编号**：S-1 ｜ **来源**：RNFEAT-02 ｜ **置信度**：已验证（依赖本体最小复现） ｜ **行为变更**：否
- **类别**：缺陷风险
- **问题位置**：
  - `apps/react/src/features/users/user-form-dialog.tsx:239-244`（`useQuery`，写入单页信封 `{ data, pagination }`）
  - `apps/react/src/features/notice/notice-form-dialog.tsx:223-239`（`useInfiniteQuery`，写入 `{ pages, pageParams }`）
  - `apps/vue/src/features/users/UserFormDialog.vue:267-271` ↔ `apps/vue/src/features/notice/NoticeFormDialog.vue:120-134`
  - `apps/nuxt/app/features/users/UserFormDialog.vue:265-269` ↔ `apps/nuxt/app/features/notice/NoticeFormDialog.vue:118-132`
  - Next 端两处同为 `useQuery`（`apps/next/src/features/{users,notice}/…-form-dialog.tsx:242 / :198`），**不受影响**
- **影响范围**：React、Vue、Nuxt 三端的「新建 / 编辑公告」与「新建 / 编辑用户」两个核心管理表单
- **风险说明**：两处都用 `queryKey: ["org", "posts", "options"]`，但一处是普通查询、一处是无限查询。TanStack Query v5 中同键指向同一缓存条目，两种观察者对数据形态的预期互不相容：
  1. **先进入用户管理页、再打开公告表单 → 公告表单渲染崩溃**。用户表单在页面中常驻挂载（`users-page.tsx:715`、`UsersPage.vue:557`），进入页面即把信封写入缓存。之后公告表单的 `useInfiniteQuery` 在构造观察者时调用 `hasNextPage → getNextPageParam(options, { pages, pageParams })`，对信封解构得到 `pages === undefined`，立即抛 `TypeError: Cannot read properties of undefined (reading 'length')`——构造发生在渲染期（React `useState` 初始化器 / Vue `setup`），组件直接挂掉。
  2. **反向顺序 → 用户表单的「岗位」下拉恒为空**：`postOptionsRes?.data ?? []` 读无限查询的缓存得到 `[]`，且 `isLoading = false`、缓存新鲜时不重新请求。
  3. **窗口比 `staleTime` 宽得多**：实测缓存过期（120 秒前）后打开公告表单**仍然崩溃**，真正的窗口是缓存条目存活期——默认 `gcTime` 5 分钟；停留在用户管理页期间无限。

  **复现记录**（`@tanstack/query-core` 5.107.1 与 5.102.8 结果一致，脚本 `.zcode/audit/tools/querykey-repro.mjs`）：

  ```text
  A.  先 useQuery(信封) → 后 useInfiniteQuery，缓存新鲜   → 构造期抛异常 TypeError
  A2. 同 A，但缓存已过期 120s                              → 构造期抛异常 TypeError
  B.  先 useInfiniteQuery → 后 useQuery，缓存新鲜          → postOptionsRes?.data ?? [] => []，isLoading=false，不重新请求
  ```
- **优化建议**：给其中一方换键即可，推荐把公告表单的无限查询改为 `["org", "posts", "options", "infinite"]`（React / Vue / Nuxt 三端同改）。两处查询互不共享缓存，行为不变。
- **预期收益**：消除三端「建用户后发公告」这一常见操作序列下的必现崩溃；岗位下拉在两种顺序下都正确。
- **验证要点**：① 进入用户管理页 → 5 分钟内打开「新建公告」应正常渲染；② 反向顺序后打开用户表单，岗位下拉应有数据；③ 公告表单的岗位 / 人员候选滚动加载仍工作；④ 三端 `pnpm test`。
- **备注**：子报告原判「仅 React、后果为下拉为空、窗口 60 秒」；主审复核时扩大到三端、加重为崩溃、更正窗口为 `gcTime`，并做了依赖本体复现。

### S-2 Next 端公告「定时发布」必现 400，功能整体不可用

- **编号**：S-2 ｜ **来源**：RNFEAT-01 ｜ **置信度**：已验证 ｜ **行为变更**：是（修复缺陷）
- **类别**：缺陷风险、跨端一致性
- **问题位置**：`apps/next/src/features/notice/notice-form-dialog.tsx:243、254`（提交 `publishTime: values.publishDate || null`）、`:446`（`field.onChange(value ? value.toString() : "")`）；`apps/next/src/lib/server/notices-service.ts:924-936`（`RFC3339_PATTERN`）；对照 `apps/react/src/features/notice/notice-form-dialog.tsx:95-109`（`toISOWithOffset`）、`:297、308`
- **影响范围**：Next 端公告新建 / 编辑弹窗中填写「发布时间」的全部提交
- **风险说明**：Next 端的 DatePicker 以 `granularity="minute"` 写入 `YYYY-MM-DDTHH:mm`（无秒、无时区），提交时未做时区转换；而 Next 服务端的校验正则要求末尾时区段 `Z` 或 `±HH:MM` **必选**。凡设置了发布时间，创建与编辑 100% 返回 400 `VALIDATION_ERROR`，提示文案是技术性的「publishTime 必须是带时区的 ISO 日期时间（RFC3339…）」。React / Vue / Nuxt 三端都有 `toISOWithOffset`，只有 Next 漏了。即便去掉服务端校验也不行——无时区字符串在 Node（UTC）下会按 UTC 解析，发布时间会漂移。
- **优化建议**：把 React 端 `toISOWithOffset`（`notice-form-dialog.tsx:95-109`）原样移植到 Next 端，两处提交改为 `toISOWithOffset(values.publishDate) || null`。回显路径 `toLocalMinuteInput` 两端已有，无需改动。
- **预期收益**：Next 端定时发布功能恢复可用；与 React / Nest 的契约语义对齐。
- **验证要点**：Next 端新建公告选择未来时间提交应成功且状态为 `draft`；到点后经惰性触发转 `published`；编辑改期再提交成功；与 React 端同一操作结果一致。

---

## 4. 高

### H-1 Next / Nuxt 的 refresh token 无 jti，「同秒重复登录 500」未随 Nest 根治同步

- **编号**：H-1 ｜ **来源**：AUTH-01 ｜ **置信度**：已验证 ｜ **行为变更**：是（新签发令牌多一个 `jti` claim，与 Nest 修复口径一致）
- **类别**：缺陷风险、跨端漂移
- **问题位置**：`apps/next/src/lib/server/auth/session.ts:151-172`（`signTokens`）、`:427-430`（refresh 轮换）；`apps/nuxt/server/lib/auth/session.ts:145-166`、`:418-421`；`apps/next/src/lib/server/auth/tokens.ts:52-67`（`signToken` 只写 `username / type / ver`）。对照已修复的 `apps/nest/src/auth/auth.service.ts:173、389`（`jti: nanoid()`）
- **影响范围**：Next / Nuxt 的登录、演示登录、刷新，以及 Next proxy 的静默刷新
- **风险说明**：refresh token 是确定性 HS256 JWT，载荷仅 `{ sub, username, type, ver }` 加秒级 `iat / exp`。同一用户同一秒内两次登录签发出**完全相同的令牌串**，第二次写入撞 `refresh_tokens.token_hash` 唯一索引（`refresh_tokens.schema.ts:27`）→ 500。Nest 端 2026-09-25 已加 `jti` 根治（mechanisms §42 坑 4），两端未同步。刷新链路同样受影响：同秒登录的两台设备并发刷新且剩余窗口相同时，第二个事务撞唯一键，异常被 catch 归一为 401，有效会话被误踢。演示站快速连点登录按钮即可触发。
- **优化建议**：按 Nest 口径平移——两端 `signTokens` 与 `refresh()` 的 refresh 载荷加 `jti: nanoid()`。服务端不消费该值，仅保证令牌串唯一；access token 不入库，无需加。
- **预期收益**：消除两端演示登录连续点击的 500 与并发轮换误踢；三端令牌格式重新对齐。
- **验证要点**：同一秒内连续两次 `POST /auth/login` 与 `/auth/demo-login`（curl 循环），修复前第二次 500、修复后均 200；存量无 `jti` 令牌按既有过期策略自然淘汰。

### H-2 Next / Nuxt 公告管理列表逐行统计已读率（N+1），Nest 已批量优化

- **编号**：H-2 ｜ **来源**：BIZ-03 ｜ **置信度**：已验证 ｜ **行为变更**：否
- **类别**：性能瓶颈、跨端漂移
- **问题位置**：`apps/next/src/lib/server/notices-service.ts:659-673`（`for (const row of rows) { … await computeStats(row.id) }`）；`apps/nuxt/server/lib/notices-service.ts:655-670`；对照 Nest 的批量实现 `apps/nest/src/modules/notice/notice.service.ts:186-332`（`computeStatsBatch`，`:474` 调用）
- **影响范围**：Next / Nuxt 端公告管理列表（每页最多 50 条）
- **风险说明**：每行 `computeStats` 内含范围行查询 + 逐部门递归 CTE + 岗位 / 直选查询 + 已读 count，约 4～6 次。`pageSize = 50`、每公告一个部门范围时约 **250 次串行查询 / 页**；范围目标多时更高。两端是 Serverless → Supabase，每次往返数十毫秒，列表延迟可达数秒并随组织规模线性劣化。Nest 端同接口已用批量版（整页约 10～20 次），两端 `computeStatsBatch` 均为零命中。
- **优化建议**：把 Nest 的 `computeStatsBatch` 平移到两端。两端已有 `loadScopesBatch` / `loadReadersBatch` 等同构批量 helper，唯独 stats 是逐行。Nest 版注释声明口径与逐条完全一致。
- **预期收益**：每页查询数从约 250 次降到约 15 次；与 Nest 延迟对齐。
- **验证要点**：改造前后 `GET /api/notices` 响应 JSON 逐字段相等（`readCount / totalCount / readRate`）；翻页手测；两端既有测试。

### H-3 Next 端标签权限治理缺通知详情前缀豁免，公告详情标签会被误关

- **编号**：H-3 ｜ **来源**：RNINFRA-01 ｜ **置信度**：已验证 ｜ **行为变更**：是（修复缺陷）
- **类别**：缺陷风险、跨端漂移
- **问题位置**：`apps/next/src/layouts/components/tags-bar.tsx:212-215`（`pruneTabs` 只传一个参数）；对照 `apps/react/src/layouts/components/tags-bar.tsx:214-220` 与 `apps/next/src/app/(authenticated)/admin-shell.tsx:116-124`（两处都传了 `LOGIN_REQUIRED_PREFIXES`）
- **影响范围**：Next 端多标签页；从通知铃 / 站内信进入公告详情（`/org/notices/:noticeId`）的用户
- **风险说明**：公告详情是「登录即可达、不走菜单权限」的路由，不在 `collectMenuPaths(menuTree)` 与 `LOGIN_REQUIRED_PATHS` 之内。TagsBar 里的治理调用漏了前缀豁免，而治理 effect 依赖 `menuTree`（RSC 布局注入的 props）——登录后首次到位、页面刷新、任何 `router.refresh()`（如角色授权保存后）都会触发一次治理，把已打开的公告详情标签当作「不可达」关掉。`admin-shell.tsx` 里另有一份带豁免的正确治理，但 TagsBar 是它的子组件、effect 先执行，删了就删了。React 端同位置注释明确写了「用户显式打开的标签不应被治理误删」。
- **优化建议**：Next 端 `tags-bar.tsx:212-215` 补第二参数 `LOGIN_REQUIRED_PREFIXES`（`lib/route-access.ts` 两端均已导出）。顺手把治理收敛为单一调用点——Next 端 admin-shell 与 tags-bar 各持一份同逻辑 effect，正是漂移温床。
- **预期收益**：公告详情标签不再被静默关闭；消除双份治理逻辑。
- **验证要点**：Next 端登录普通账号 → 从通知铃进入公告详情 → 去角色管理页保存一次授权 → 回到标签栏，公告详情标签应保留；刷新页面复测。

### H-4 Next 端公告接收人候选截断在首页 50 条，长列表组织选不到后面的人

- **编号**：H-4 ｜ **来源**：RNFEAT-03 ｜ **置信度**：已验证 ｜ **行为变更**：是（补齐缺失功能）
- **类别**：缺陷风险、跨端漂移
- **问题位置**：`apps/next/src/features/notice/notice-form-dialog.tsx:197-213`（两处 `useQuery` 首页 50 条）；`apps/next/src/features/notice/notice-scope-selector.tsx`（无滚动加载）；对照 `apps/react/src/features/notice/notice-form-dialog.tsx:220-262`（`useInfiniteQuery` + `ListBoxLoadMoreItem`）
- **影响范围**：Next 端公告发布 / 编辑；岗位或人员数超过 50 的组织
- **风险说明**：React 基准已改为无限查询滚动加载（注释：「不再截断在首页 50 条——长列表组织的岗位 / 人员全量可选」），Next 端仍是普通查询首页 50 条、无搜索参数、无加载更多。演示数据本身就有 **150 个用户**（`apps/nest/scripts/demo-reset.ts:64`），即演示站上第 51 个之后的用户在 Next 端**永远无法被选为接收人**；编辑一条范围含这些目标的公告时，已选项匹配不到候选、无法单独取消勾选。
- **优化建议**：把 React 端的 `useInfiniteQuery` + `ScopePaging` + `ListBoxLoadMoreItem` 方案同步到 Next（两端同为 react-aria-components，无平台障碍）。**注意**：落地时避开 S-1 的键冲突，直接用带 `"infinite"` 维度的键。
- **预期收益**：Next 端公告范围选择与 React 基准对齐。
- **验证要点**：造 51+ 个岗位 / 用户，Next 端滚动选择器应加载全部；编辑含第 51+ 目标的公告，已选回显与取消勾选正常。

### H-5 Next / Nuxt 字典项 i18nKey「清空」静默失效

- **编号**：H-5 ｜ **来源**：BIZ-01 ｜ **置信度**：已验证 ｜ **行为变更**：是（Next / Nuxt 空串从「静默忽略」变为「清空」）
- **类别**：缺陷风险、跨端一致性
- **问题位置**：`apps/next/src/app/api/dict/items/[id]/route.ts:70`、`apps/nuxt/server/api/dict/items/[id].put.ts:66`（`i18nKey: i18nKey || undefined`）；`apps/next/src/lib/server/dict-service.ts:335`（`dto.i18nKey ?? existing.i18nKey`）；对照 `apps/nest/src/modules/dict/dict.service.ts:266`（`dto.i18nKey !== undefined ? dto.i18nKey : existing.i18nKey`）
- **影响范围**：Next / Nuxt 端字典管理页「编辑字典项 → 清空 i18nKey → 保存」；React / Vue（走 Nest）不受影响
- **风险说明**：四端前端约定「`i18nKey` 传空串表示清空」（React 表单 schema 明确放行空串）。Nest 端 `@Length(0, 100)` 允许空串并以 `!== undefined` 判别，空串落库、清空成功。Next / Nuxt 的 route 层先 `trim()` 再 `|| undefined`，空串变成 `undefined`，service 层 `??` 兜底回原值——**用户清空后保存返回成功，旧值原样保留，无任何提示**。同一模式不影响 `description`（`??` 不吞空串）。
- **优化建议**：两端 route 层删掉 `|| undefined`，空串原样传给 service；service 改为与 Nest 同语义的 `dto.i18nKey !== undefined ? dto.i18nKey : existing.i18nKey`。
- **预期收益**：两端 i18nKey 清空与 Nest 行为一致。
- **验证要点**：两端将带 i18nKey 的字典项清空保存，重新打开确认为空；不传该字段时保留旧值；与 Nest 端同一操作结果一致。

### H-6 定时发布的惰性触发存在并发竞态且无事务：可致全员重复收通知或永久丢通知

- **编号**：H-6 ｜ **来源**：BIZ-02 ｜ **置信度**：已验证（代码路径读全；并发时序基于 READ COMMITTED 语义推演） ｜ **行为变更**：否
- **类别**：缺陷风险（竞态）、错误处理（事务缺失）
- **问题位置**：`apps/next/src/lib/server/notices-service.ts:555-582`（`publishDueNotices`），调用点 `:603 / :692 / :813`；`apps/nuxt/server/lib/notices-service.ts:553-580`，调用点 `:601 / :690 / :811`；Nest 同构 `apps/nest/src/modules/notice/notice.service.ts:1199-1229` + `notice-publish-cron.service.ts:15`（每分钟 cron）
- **影响范围**：三端定时发布公告；Next / Nuxt 端每个「公告管理列表 / 我的公告 / 详情」请求都会先执行一次扫描
- **风险说明**：三段叠加：① 状态翻转 `update … where id = ?` **不带 `status = 'draft'` 条件**、无行锁——两个并发请求读到同一批到期草稿后各自发通知，范围内每个用户收到 2 条相同通知（`notifications` 表无唯一约束，事后无法去重）；② 翻转与 `notifyScopePublish` **不在同一事务**（对照 `createNotice` 是事务化的）——翻转成功后写通知抛错，公告已是 `published`，扫描条件永远不再命中，**通知永久丢失**；③ Next / Nuxt 的触发面是每个用户请求（Serverless 无单进程串行保证），比 Nest 的单进程 cron 大得多。
- **优化建议**：把状态翻转改为原子条件更新并以其结果闸门通知写入——`update notices set status = 'published' where id = ? and status = 'draft'`，仅当受影响行数为 1 时再发通知；Next / Nuxt 进一步把两步包进 `db.transaction`。正常路径结果完全一致。
- **预期收益**：消除重复通知与永久丢通知两类数据错误；并发访问下幂等。
- **验证要点**：构造一条到期草稿，并发 `Promise.all` 打列表与详情接口，确认 `notifications` 只增一批；Nest 端跑 notice 相关 e2e（31 用例基线）。

### H-7 Next / Nuxt 服务端约 2.2 万行核心逻辑零自动化测试，且不在契约冒烟范围内

- **编号**：H-7 ｜ **来源**：主审横切发现 + DATA-09 ｜ **置信度**：已验证 ｜ **行为变更**：否
- **类别**：结构合理性（回归保护缺口）
- **问题位置**：`apps/next/src/lib/server/**` 与 `apps/next/src/app/api/**`（约 1.14 万行）、`apps/nuxt/server/**`（约 1.13 万行）——目录下无任何 `*.test.*`；`apps/next/vitest.config.ts`（`include` 仅 `src/**/__tests__/**/*.test.ts`，注释明示「只覆盖 src/lib 纯逻辑」）；`apps/nuxt/scripts/contract-diff.mjs`（只比对 Nuxt ↔ Nest、只覆盖 31 条只读 GET、`.github/workflows/` 无引用）；对照 `apps/nest/test/*.e2e-spec.ts`（7 文件 30 用例）
- **影响范围**：Next / Nuxt 两端全部服务端行为；三端一致性的持续保障
- **风险说明**：同一套业务逻辑有三份独立实现，其中两份没有任何自动化回归保护，也不在契约冒烟脚本的覆盖范围内（脚本不含 Next、不含写操作、不进 CI）。这不是假设性风险——本报告 **H-1、H-2、H-5、M-1、M-2 全部是「Nest 侧已正确、两端未同步」**，而现有工具链没有任何一环能发现它们。`backlog` 已登记「Nest service 层单测未建」，但两端服务端零测试这一点此前未登记。

  | 端 | 测试文件 | 源码文件 | 用例数 | 服务端测试 |
  | --- | --- | --- | --- | --- | --- |
  | nest | 7 | 118 | 约 30 | 7 个 e2e（auth / rbac / super-admin / demo / password / throttler / health） |
  | next | 6 | 324 | 约 43 | **0** |
  | nuxt | 10 | 373 | 约 99 | **0** |
  | react | 9 | 246 | 约 96 | — |
  | vue | 11 | 267 | 约 102 | — |
  | website | 2 | 42 | 约 9 | — |

- **优化建议**：分两步、按风险排序，不要求一次补齐。① **把 contract-diff 扩到 Next 并进 CI**：三端各起一个实例成本偏高，可改为对同一隔离库直接调用 service 层函数做「三端同输入同输出」断言（无需起服务），从最易漂移的写路径起步——`PUT /roles/:id/menus`、`PATCH /org/depts/sort`、`POST /notices`（定时发布）、字典项更新。② **把 Nest 已有的 7 个 e2e 场景平移成两端 service 层测试**：认证链路、RBAC 聚合、super_admin 保护、演示只读守卫、密码策略——这些恰好是两端漏同步概率最高的地方。
- **预期收益**：跨端漂移在 CI 阶段暴露，而不是靠逐行 diff 纪律；本报告 H-1 / H-2 / H-5 这类问题在引入时即被拦截。
- **验证要点**：新增用例全绿；临时在 Next 端去掉某处已对齐的修复（如 H-1 的 `jti`），对应测试应转红。

---

## 5. 中

### 5.1 服务端（三端对比）

#### M-1 Next / Nuxt 路由层入参校验整体宽松于 Nest DTO：多处非法输入静默入库或 500

- **编号**：M-1 ｜ **来源**：RBAC-01 + BIZ-09 ｜ **置信度**：已验证 ｜ **行为变更**：是（两端对非法输入的响应从 500 / 静默成功变为 400）
- **类别**：缺陷风险、跨栈语义漂移
- **问题位置**：Next `apps/next/src/app/api/users/route.ts:104,113-127`、`users/[id]/route.ts:72-78,113-123`、`roles/route.ts:83`、`roles/[id]/route.ts:65`、`menus/route.ts:70-77`、`menus/[id]/route.ts:47-73`、`notices/route.ts:44`、`logs/route.ts:33`；Nuxt `server/api/**` 同构位置（`users.post.ts:74`、`users/[id].put.ts:66-68,111-114`、`roles/[id].put.ts:59` 等）。Nest 基准：`apps/nest/src/modules/users/dto/user-create.dto.ts:52-74` 及各模块 DTO
- **影响范围**：两端 users / roles / menus / notices / logs / notifications / directory / dict / depts 的写接口与部分查询参数。四端 UI 提交前都有 zod 校验，以下差异**仅非 UI 客户端**可触达
- **风险说明**：Nest 用 class-validator DTO 做字段级白名单，两端靠 route 层手写校验，已漂移出 17 处：

  | # | 字段 / 接口 | Nest | Next / Nuxt | 后果 |
  | --- | --- | --- | --- | --- |
  | 1 | `roleIds` / `postIds` 数组元素 | `@IsString({ each })` → 400 | `as string[]` 直接断言 | 数字元素 → **500** |
  | 2 | `entryDate` | 正则 `^\d{4}-\d{2}-\d{2}$` → 400 | 只判非空字符串 | `"2026/01/01"` → **500** |
  | 3 | dept 更新 `parentId` 空串 | 无长度校验直传 → FK violation **500** | 归一为 `null`（移动为顶级）200 | 两端 500、两端 200 |
  | 4 | roles `enabled`、menus `keepAlive` / `hideInMenu` / `enabled` / `defaultOpen` | `@IsBoolean` → 400 | `Boolean(x)` 强转 | 字符串 `"false"` → **`true`**，停用请求被反转 |
  | 5 | POST `/users` `status` | `@IsIn` → 400 | 任意值归一为 `active`（`users-service.ts:563`） | 非法值建出启用用户 |
  | 6 | `employeeNo` | `@MaxLength(50)` | 无 | 任意长入库 |
  | 7 | `sort`（roles / menus） | `@IsInt @Min(0)` | 仅 `typeof === "number"` | 负数、小数入库 |
  | 8 | PUT `/menus/:id` `label` / `icon`、dict item `value` 空串 | `@Length(1, n)` → 400 | 只查上限 | 可写空串 |
  | 9 | PUT `/users/:id` `gender: ""` | `@IsIn` → 400 | 归一 `null` 清空 | 一端 400、一端清空 |
  | 10 | `avatar` 非字符串 | `@IsString` | 透传 | 对象 → 500 |
  | 11 | notices `status`、logs `type` | `@IsIn` → 400 | 透传 | 非法值返回空列表 200 |
  | 12 | notices/mine `readStatus`、directory `employmentStatus` | `@IsIn` → 400 | 不匹配时取默认 | 静默当作未筛选 / 在职 |
  | 13 | notifications `unreadOnly` | `@IsIn(['true','false'])` | `=== "true"` | 其他值当 `false` |
  | 14 | dept 更新 `code` 空串 | `@Length(1,50)` → 400 | 归一 `null` 清空 | 一端 400、一端清空 |
  | 15 | `keyword` / `search` 首尾空格 | 原样匹配 | `trim()` 后匹配 | 带空格的检索词结果不同 |

  无注入风险（全部参数化）。第 1、2、3 行会 500，第 4 行语义反转，建议优先。
- **优化建议**：两端 route 层补齐与 Nest DTO 同口径的类型 / 枚举 / 正则 / 长度校验。布尔字段改严格判定 `x === true || x === false`。若判断非 UI 客户端的一致性不值得全量投入，至少补齐会 500 与语义反转的 4 行，其余备案为已知偏差。
- **预期收益**：三端同一非法输入同一响应；消除两端 4 类 500。
- **验证要点**：三端发同一组非法载荷（`roleIds:[1]`、`entryDate:"2026/01/01"`、`enabled:"false"`、`parentId:""`），断言状态码与错误码一致；合法路径回归。

#### M-2 `updatedAt` 自动维护机制三端不一致：`$onUpdate` 仅 Nest 存在

- **编号**：M-2 ｜ **来源**：DATA-01 ｜ **置信度**：已验证 ｜ **行为变更**：是（两端被漏掉的路径会开始刷新 `updated_at`）
- **类别**：跨栈语义漂移
- **问题位置**：`apps/nest/src/db/schema/*.schema.ts`（8 处 `.$onUpdate(() => new Date())`，如 `users.schema.ts:76-79`）；`apps/next/src/db/schema.ts:36-41`、`apps/nuxt/server/db/schema.ts:36-42`（无钩子）。两端漏维护点：`apps/next/src/lib/server/account-service.ts:284`（改邮箱）、`:323`（改密码）、`:342、367`（头像）、`notices-service.ts:571`（定时发布）、`:1145`（撤回）、`users-service.ts:849、894`（软删）；Nuxt 同构
- **影响范围**：共享库中同一行经不同端写入后的 `updated_at`；用户列表按 `updatedAt` 排序时的次序
- **风险说明**：Nest 每条 update 自动附加 `updated_at`；两端靠业务代码手动 `set`，上述路径漏了——同一条语句在 Nest 刷新、在两端不刷新。影响限于时间戳元数据的展示与排序，不涉及业务数据正确性。
- **优化建议**：两端 `schema.ts` 的业务表 `updatedAt` 补 `.$onUpdate(() => new Date())`（Drizzle 查询构建层行为，不改 DDL，一次对齐所有路径）；或逐个 service 补 `updatedAt`（易再漏）。
- **预期收益**：三端 `updated_at` 语义归一；后续新增写路径不再踩坑。
- **验证要点**：两端改邮箱 / 换头像 / 触发定时发布后查对应行 `updated_at` 应刷新；两端 build 与既有测试通过。

#### M-3 Nest 端 Drizzle SQL 日志硬编码恒开，生产环境每条 SQL 含参数值打到 stdout

- **编号**：M-3 ｜ **来源**：DATA-03 + AUTH-02 ｜ **置信度**：已验证 ｜ **行为变更**：是（生产不再输出 SQL 日志）
- **类别**：资源使用、跨端不一致
- **问题位置**：`apps/nest/src/db/client.ts:35`（`logger: true`）；对照 `apps/next/src/db/client.ts:46`、`apps/nuxt/server/db/client.ts:42`（`process.env.NODE_ENV !== "production"`）
- **影响范围**：Nest 生产实例（Render）全部查询
- **风险说明**：三端中唯一恒开端。每条 SQL 连同参数（用户名、邮箱、`tokenHash`、菜单标题等业务值；登录密码不入 SQL）同步写 stdout。按每请求 3 条、10 req/s 估算每分钟约 1800 行，淹没真实错误并挤占 Render 日志配额。
- **优化建议**：改为 `process.env.NODE_ENV !== "production"`，与两端一字不差对齐。
- **预期收益**：生产日志量降约 70～80%；三端口径一致。
- **验证要点**：本地 `NODE_ENV=production` 启动后请求任意接口不再打印 SQL；开发环境仍打印。

#### M-4 Next / Nuxt 的唯一冲突兜底分支把原始 DB 错误吞成 500 且不落任何日志

- **编号**：M-4 ｜ **来源**：RBAC-02 + BIZ-10 + AUTH-11 ｜ **置信度**：已验证 ｜ **行为变更**：否
- **类别**：错误处理
- **问题位置**：`apps/next/src/lib/server/{users,roles,depts,posts,dict,account}-service.ts` 的 `mapUniqueViolation` / `handleUniqueError` 兜底分支（如 `users-service.ts:490-498`、`depts-service.ts:112-132`）；Nuxt 同构。对照 `apps/nest/src/modules/users/users.service.ts:276`（未识别则 `throw err`，由全局过滤器落 error 日志）
- **影响范围**：两端 users / roles / depts / posts / dict / 改邮箱的全部创建与更新
- **风险说明**：约束名不含预设关键字的任何 DB 错误（FK 违反、连接故障、非空约束）一律 `throw new ServerApiError(500, "INTERNAL_ERROR")`。`handleRouteError` 对 `ServerApiError` 走透传分支——**不写 error 日志、不打 console**，原始堆栈完全丢失。典型触发：角色在事务外校验后被并发删除 → 事务内 FK 违反 → 只剩「服务器内部错误」六字。
- **优化建议**：兜底分支改为重新抛出原始 `error`（交给 `handleRouteError` 走统一 500 + 日志路径），或至少 `console.error` 原始错误。响应体不变。
- **预期收益**：500 可归因；与 Nest 可观测性对齐。
- **验证要点**：人为制造 FK 违反，确认响应仍为 500 `INTERNAL_ERROR` 且日志出现原始错误；唯一冲突仍 409。

#### M-5 Nest 全局异常过滤器对所有 ≥400 响应写 error 日志，未鉴权的 401 / 403 / 404 可被无限刷库

- **编号**：M-5 ｜ **来源**：AUTH-03 ｜ **置信度**：已验证 ｜ **行为变更**：是（`logs` 表内容变化）
- **类别**：资源使用、错误处理、三端口径不一
- **问题位置**：`apps/nest/src/common/filters/http-exception.filter.ts:106-139`（排除清单仅 `DEMO_READONLY` 与 `TOO_MANY_REQUESTS`）；对照 `apps/next/src/lib/server/route-helpers.ts:48-79`（仅未捕获异常写日志）
- **影响范围**：Nest 全部受鉴权保护接口；共享库 `logs` 表
- **风险说明**：过滤器的注释已明言「逐条记录等于为刷量流量开放新的刷库通道」并排除了 429，但 401 / 403 / 404 未排除。`AuthThrottlerGuard` 只挂 `AuthController`，其余接口无应用层限流——用无效 token 循环打任意接口，每请求一条 `type=error` 的 insert。1000 次 / 分钟即 1000 行垃圾日志，挤占连接与表空间、灌满管理员日志页。同一行为在两端不落库，三端审计口径不一。
- **优化建议**：与既有 429 同口径扩展排除（如「401 且请求无 Authorization 头」不落库），或对同 IP + path + code 做进程内限频；同时明确三端口径是否有意不同，若是请在 mechanisms 登记。
- **预期收益**：消除无鉴权刷库通道。
- **验证要点**：`for i in {1..30}; do curl -H "Authorization: Bearer invalid" /api/users; done` 后 `logs` 无 30 条新增；已登录的越权操作仍产生 `FORBIDDEN` 日志。

#### M-6 Next proxy 每个页面请求执行 6～11 次 DB 查询，menus 全表被重复读 3 次

- **编号**：M-6 ｜ **来源**：AUTH-04 ｜ **置信度**：已验证 ｜ **行为变更**：否（若加短 TTL 缓存则菜单变更可见性有 ≤60s 延迟，可选）
- **类别**：性能瓶颈
- **问题位置**：`apps/next/src/proxy.ts:51-66`（`getSessionUser`）、`:114-149`（`resolvePathGate`）；`apps/next/src/lib/server/menus-service.ts:58-101`（`buildAllowedMenuIds`）、`:168-187`（`findMenuTree`）、`:618-629`（`getAllMenuPaths`）
- **影响范围**：Next 端所有已登录页面导航
- **风险说明**：每个页面请求：会话校验 3 查询；路径门卫里 `findMenuTree`（普通用户全量 menus ×2 + 权限聚合）与 `getAllMenuPaths`（又一次全量 menus）并行——同一请求内 menus 全表 `SELECT` 3 次；access 过期触发静默刷新时再翻倍；RSC 布局层又 3 查询。menus 是低频变更表，却没有任何缓存。Serverless → Supabase 按次计延迟。
- **优化建议**：① `getAllMenuPaths` 与 `findMenuTree` 共享同一次全量读取（纯去重，零行为差异）；② 模块级短 TTL（30～60s）缓存全量 menus 行，权限过滤仍每请求按用户实时算（可选）；③ `refresh()` 内部的 `loadUserWithPermissions` 换成轻量存在性查询。
- **预期收益**：普通用户每页面请求查询数从 6～8 降到 4～5；过期场景从 10～13 降到 6～7。
- **验证要点**：开发态 Drizzle logger 观察查询计数；回归菜单 403 门卫（未授权路径仍跳 `/403`、动态路由父级判定不变）。

#### M-7 `PUT /roles/{id}/menus` 并发「全删全插」无行锁，双击保存可命中主键冲突 500

- **编号**：M-7 ｜ **来源**：RBAC-03 ｜ **置信度**：已验证（并发时序基于 READ COMMITTED 推演） ｜ **行为变更**：是（仅并发场景从 500 变为串行成功）
- **类别**：缺陷风险（竞态）
- **问题位置**：`apps/nest/src/modules/roles/roles.service.ts:446-457`、`apps/next/src/lib/server/roles-service.ts:566-578`、`apps/nuxt/server/lib/roles-service.ts:560-574`；同仓先例 `apps/nest/src/modules/users/users.service.ts:633-637`（已用 `for('update')`）
- **影响范围**：三端角色授权保存
- **风险说明**：全删全插在事务内，但未锁定 `roles` 行。两个并发请求：B 的 `DELETE` 阻塞在 A 的行锁上，A 提交后 B 按旧快照删除（删不到 A 新插的行），随后 B 的 `INSERT` 撞 `(role_id, menu_id)` 联合主键 → 500。授权抽屉重复提交即可触发；Next / Nuxt 还会走 M-4 的无日志路径。
- **优化建议**：事务内先 `tx.select().from(roles).where(eq(roles.id, id)).for("update")` 串行化同一角色的授权写入，复用 users 模块既有模式，三端同款。
- **预期收益**：并发保存从一方 500 变为串行全成功。
- **验证要点**：两个并发 `PUT /roles/{id}/menus` 同载荷，修后都 200 且终态与载荷一致。

#### M-8 用户批量删除三端实现漂移：两端逐 id 校验（2N 次查询）、重复 id 容忍度与错误码优先级不同

- **编号**：M-8 ｜ **来源**：RBAC-08 ｜ **置信度**：已验证 ｜ **行为变更**：是（两端对重复 id 从 400 变为接受、部分场景错误码变化）
- **类别**：性能瓶颈、跨端一致性
- **问题位置**：`apps/nest/src/modules/users/users.service.ts:166-196,752-789`（`assertBatchOperable` 批量）；`apps/next/src/lib/server/users-service.ts:865-904`、`apps/nuxt/server/lib/users-service.ts:867-906`（`for (const id of ids) await assertTargetOperable(...)`）
- **影响范围**：三端 `DELETE /users?ids=`
- **风险说明**：① 查询数——两端每个 id 2 次查询，批量 50 时 101 次往返，Nest 为 3 次；② 含重复 id 时 Nest 接受、两端 400「包含无效或已删除的用户」；③ 保护错误码优先级——Nest 分层判定返回最高优先命中（本人 → admin → super_admin），两端按客户端顺序取首个命中。保护规则本身（全有全无）三端一致。
- **优化建议**：两端改为与 Nest 同构的批量版：一次 `filterSuperAdminIds(ids + operatorId)` + 顺序分层判定。
- **预期收益**：大批量少约 98 次往返；三端同一请求返回同一错误码。
- **验证要点**：同批 ids（含重复、含 admin、含本人）分别打三端，断言状态码与错误码一致。

#### M-9 催办的站内信写入三端三种形态且均无事务

- **编号**：M-9 ｜ **来源**：BIZ-04 ｜ **置信度**：已验证 ｜ **行为变更**：否
- **类别**：性能瓶颈、错误处理、跨端一致性
- **问题位置**：Nest `apps/nest/src/modules/notice/notice.service.ts:1166-1173`；Next `apps/next/src/lib/server/notices-service.ts:1354-1361`；Nuxt `apps/nuxt/server/lib/notices-service.ts:1347-1354`
- **影响范围**：三端公告催办
- **风险说明**：① Nest 把全部未读用户一次性多行 `INSERT`、未分批（同文件 `notifyScopePublish` 按批 1000 并注明原因），约 1.3 万行触 PG 绑定参数上限；② 两端 `for (…) await insertNotification(...)` 逐条串行——5000 未读即 5000 次往返，有 HTTP 超时风险；③ 三端「写通知 → 写催办日志」都不在事务内，中途异常时已发的通知不回滚、`notice_remind_logs` 未写入 → 24h 防频未生效，重试会给已收到的人再发一轮。
- **优化建议**：三端统一为 `notifyScopePublish` 的成熟形态：分批 1000 批量 INSERT + 通知与催办日志同事务。返回结构 `{ remindedCount }` 不变。
- **预期收益**：大范围催办从分钟级降到秒级；部分失败可整体回滚，24h 防频可靠。
- **验证要点**：大范围催办后通知条数 = 未读数；24h 内重复调用返回 409 `NOTICE_REMIND_TOO_FREQUENT`；三端返回值一致。

#### M-10 撤回语义缺口：已撤回公告仍可催办、已发出的站内信不失效（三端一致）

- **编号**：M-10 ｜ **来源**：BIZ-05 ｜ **置信度**：已验证 ｜ **行为变更**：是（产品语义决策）
- **类别**：缺陷风险（状态机）
- **问题位置**：`apps/nest/src/modules/notice/notice.service.ts:1128-1182`（`remind` 无 status 校验）、`:980-1004`（`withdraw` 不清理 notifications）；Next `notices-service.ts:1305-1375 / :1122-1153`；Nuxt 同构
- **影响范围**：三端公告撤回 / 催办；范围内普通用户的铃铛
- **风险说明**：① `remind` 只校验存在 + 操作者 + 24h 防频 + 未读非空，不看公告状态——已撤回公告的未读名单照常算出，催办通知的链接指向已撤回公告，点开即 403，成为死通知；② `withdraw` 只翻状态，不处理已发出的 `notice_publish` 站内信，同样点开 403。对照 `remove` 在事务内清理站内信（注释明言要避免死通知），撤回场景无对等处理，且没有重新发布接口。
- **优化建议**：需你拍板：a) `remind` 增加 `status === 'published'` 校验（否则 409 `NOTICE_NOT_PUBLISHED`）；b) `withdraw` 同事务内按 link 删除或软标记对应站内信（对齐 `remove`）。
- **预期收益**：状态机闭环；铃铛不再出现点开即 403 的通知。
- **验证要点**：撤回后调用 remind 期望 409；撤回后铃铛不再出现该公告通知；三端手测 + Nest e2e。

#### M-11 概览统计的「组织数 / 岗位数」不排软删记录，与其他 KPI 口径不一致（三端一致）

- **编号**：M-11 ｜ **来源**：BIZ-06 ｜ **置信度**：已验证 ｜ **行为变更**：是（存在软删数据时数值变小）
- **类别**：缺陷风险（口径）
- **问题位置**：`apps/nest/src/modules/stats/stats.service.ts:133-134`、`apps/next/src/lib/server/stats-service.ts:144-145`、`apps/nuxt/server/lib/stats-service.ts:137-138`
- **影响范围**：三端 Dashboard 概览
- **风险说明**：同一函数内 `users` 计数带 `isNull(deletedAt)`、`notices` 带软删过滤，而 `count().from(depts)` / `.from(posts)` 无过滤——两者都是软删模型。删除后概览 KPI 不下降，与组织管理页的 `total` 对不上。
- **优化建议**：两处 count 补 `isNull(depts.deletedAt)` / `isNull(posts.deletedAt)`，三端同步。
- **预期收益**：KPI 与管理页口径一致。
- **验证要点**：删除一个空组织 / 空岗位后对比概览数值；三端返回一致。

#### M-12 已读 / 未读名单每次请求全量装载后内存分页

- **编号**：M-12 ｜ **来源**：BIZ-07 ｜ **置信度**：已验证 ｜ **行为变更**：否
- **类别**：性能瓶颈
- **问题位置**：Nest `apps/nest/src/modules/notice/notice.service.ts:1047-1125`（`loadReadStatEntries`）+ `:1037-1039`（`slice`）；Next `notices-service.ts:1156-1296`；Nuxt 同构
- **影响范围**：三端公告已读 / 未读名单（含每次翻页）与催办前置计算
- **风险说明**：每次翻页都执行：范围全量解析（递归 CTE × 部门数 + 3 段用户查询）→ 已读行全取 → 范围内全部用户行全取 → 主岗联查 → `buildDeptPathMap()` 部门全表 → 内存过滤排序 → `slice` 取当页 10 条。范围 1 万人时每翻一页传输约 2 万行，只为返回 10 条。
- **优化建议**：把「已读 / 未读 + 在职过滤」下推为 SQL（`LEFT JOIN notice_read_records` + `WHERE` + `ORDER BY` + `LIMIT / OFFSET`）；或至少在单次请求内复用范围解析结果（翻页场景可接受现状，但应在组织规模扩大前改造）。
- **预期收益**：翻页查询从 O(范围人数) 降到 O(pageSize)。
- **验证要点**：改造前后同参数返回逐条一致（含排序：已读按 `readAt` 降序、未读按 `displayName` zh-CN 序）。

#### M-13 发布范围解析在循环内逐部门执行递归 CTE，详情访问全量展开范围用户数组做 `includes`

- **编号**：M-13 ｜ **来源**：BIZ-08 ｜ **置信度**：已验证 ｜ **行为变更**：否
- **类别**：性能瓶颈
- **问题位置**：`apps/nest/src/modules/org/org-views.ts:296-300`、`:764-769`；Next `notices-service.ts:322-338`、`:844-845`；Nuxt 同构
- **影响范围**：三端所有依赖范围解析的路径——列表已读率、详情可见性校验、催办、发布通知
- **风险说明**：契约允许 `scopeTargets` 至多 100 项 → 最多 100 次串行递归 CTE；随后 `resolveScopeUserIds` 返回全量用户 ID 数组，详情页 `scopedUserIds.includes(user.id)` 在万人范围时线性扫。公告详情是全员消费路径，每个范围内用户每次打开都重复全量展开。
- **优化建议**：① 多部门子树合并为单条 CTE（`WHERE id = ANY(?)` 起始集）；② 可见性判定改为 `EXISTS` 谓词或先用 `SELECT 1 FROM users WHERE id = 当前用户 AND dept_id IN (子树)` 短路。判定结果不变。
- **预期收益**：范围解析查询数从「部门数 + 3」降到 2～3 条；详情不再传输全量用户 ID。
- **验证要点**：对同一公告逐个用户视角对比可见 / 不可见判定与 403 `NOTICE_NOT_VISIBLE` 行为；已读率数值不变。

#### M-14 迁移 0009 落库后未重新 pull：Next / Nuxt 的 Schema 声明与真实库两处漂移

- **编号**：M-14 ｜ **来源**：DATA-02 ｜ **置信度**：漂移已验证；成因较可能 ｜ **行为变更**：否（纯声明层）
- **类别**：可维护性、声明漂移
- **问题位置**：`apps/next/src/db/schema.ts:91`（`users.deptId` 无 `onDelete`）、`:169-180`（缺 `dict_items_type_label_unique`）；`apps/nuxt/server/db/schema.ts` 同位置；对照 `apps/nest/drizzle/0009_sudden_khan.sql`、`0007_smart_gorgon.sql:114`
- **影响范围**：仅代码声明层；运行时不受影响（真实库约束齐全，三端字典错误处理都按约束名识别）
- **风险说明**：Next 的 `drizzle.config.ts` 注释自称「`db:pull` 产物为唯一提交件、Nest 迁移后手动重新 pull」，该流程自 0009 起未闭环；`users.deptId` 的 `.references()` 简写疑似手工编辑痕迹。若将来有人基于两端 schema 对比或生成迁移，会丢这两项约束。
- **优化建议**：重跑 `pnpm db:pull` 并按既有 `sync-pulled-schema.mjs` 流程同步，Nuxt 随平移；把「Nest 迁移后必须重新 pull + 平移 Nuxt」写进数据库变更步骤。
- **预期收益**：声明与真实库归一。
- **验证要点**：pull 后 diff 应新增上述两项声明；type-check / build 通过；不产生迁移 SQL 变更。

### 5.2 前端

#### M-15 Nuxt 端 `fetchMenus` 吞掉加载失败，导致守卫误跳 403、错误重试界面成为死分支

- **编号**：M-15 ｜ **来源**：VN-01 ｜ **置信度**：已验证 ｜ **行为变更**：是（接口故障场景下从「静默降级 + 403」变为「错误界面 + 可重试」）
- **类别**：错误处理、跨端漂移
- **问题位置**：`apps/nuxt/app/lib/menu-fetch.ts:36-42`（`try/catch` 返回 `[CONSOLE_MENU_NODE]`）；受影响路径 `apps/nuxt/app/middleware/auth.global.ts:66-73`、`apps/nuxt/app/layouts/admin.vue:81、400-421`；对照 `apps/vue/src/lib/menu-fetch.ts:33-37`（不 catch）
- **影响范围**：仅 Nuxt 端。`GET /api/menus` 由 Nuxt 自己的 serverless 接口（`server/api/menus.get.ts`）提供，冷启动或故障窗口即触发
- **风险说明**：Vue 端让异常进入 vue-query 的 error 态；Nuxt 端注释写明「接口加载失败时回退为仅控制台节点」——降级是有意的，但带来三条连锁副作用：① `admin.vue` 的「权限检查失败」覆盖层与重试按钮由 `error` 驱动，`fetchMenus` 永不抛错 ⇒ **重试界面不可达**；② 守卫以 `menus.length > 0` 决定是否校验，吞错后的 `[CONSOLE_MENU_NODE]` 非空 ⇒ 访问任意业务路径被导向 **`/403`**（Vue 端同场景按「菜单不可用」放行）；③ 伪成功结果被登录后的预取缓存 60s，故障期间无自愈入口。
- **优化建议**：删除 Nuxt 端的 `try/catch`，恢复与 Vue 同构的「抛错进 error 态」语义（`admin.vue:81` 已有 `error.value ? [CONSOLE_MENU_NODE] : …` 的渲染层兜底）。若吞错回退另有未备案的意图，至少把 catch 收窄并修正守卫判据。
- **预期收益**：菜单接口故障期间 Nuxt 端行为与 Vue 一致（可重试、不误杀权限）。
- **验证要点**：拦截 `/api/menus` 后登录 Nuxt 端：应看到错误覆盖层与重试按钮；故障期间直访 `/settings/users` **不应**出现 `/403`；恢复后点重试侧边栏完整。

#### M-16 Next 端 `setFilters` 缺「同值幂等」守卫，同值筛选仍重置页码并重发请求

- **编号**：M-16 ｜ **来源**：RNINFRA-02 ｜ **置信度**：已验证 ｜ **行为变更**：是（消除缺陷性的多发请求）
- **类别**：性能瓶颈、跨端漂移
- **问题位置**：`apps/next/src/hooks/create-list-store.ts:78-83`；对照 `apps/react/src/hooks/create-list-store.ts:76-95`（注释指向 mechanisms §4.2 的修复）
- **影响范围**：Next 端全部 10+ 个列表页
- **风险说明**：React 版对 patch 逐键 `Object.is` 比较、全部同值时返回原 state；Next 版完全缺失。任何同值 `setFilters`（Select 重选同值、通讯录页 URL ↔ store 同步 effect 与「重置」的组合时序——`directory-page.tsx:131-137` 恰有此场景）都会 `epoch + 1`、`page` 强制回 1、多发一次请求。React 端同操作为 no-op。
- **优化建议**：把 React 版 `create-list-store.ts:76-95` 的幂等分支逐字平移到 Next。
- **预期收益**：消除重复请求与页码误重置；两端列表行为一致。
- **验证要点**：Next 端通讯录页选同一部门两次应只发一次请求；`?deptId=x` 落地后点「重置」不双发。

#### M-17 React / Next 五个页面无错误态，接口失败伪装成「空数据」

- **编号**：M-17 ｜ **来源**：RNFEAT-05 ｜ **置信度**：已验证 ｜ **行为变更**：是（新增错误态 UI）
- **类别**：错误处理
- **问题位置**：`apps/react/src/features/notice/my-notices-page.tsx:123-137`、`menus/menus-page.tsx:66-71`、`dicts/dicts-page.tsx:73-77,108-114`、`org/depts-page.tsx:78-83`、`permissions/permissions-page.tsx:47`；Next 同名文件同构
- **影响范围**：两端「我的公告」、菜单管理、字典管理、组织管理、权限管理
- **风险说明**：这些页面的查询只解构 `data / isLoading`，请求失败时 `data = undefined` 落入空态分支，错误与「真的没有数据」不可区分，无重试入口。对照 users / roles / logs / notices / directory / posts 六页都把 `isError` 传给了 DataTable。网络抖动、后端 5xx、权限位被收回（403）时即可见。
- **优化建议**：按各页现有容器补错误分支：列表页接 `isError / refetch` 渲染 `ErrorContent`；树 / 字典左栏参照 `role-grant-drawer.tsx:556-576` 的 `ErrorContent + Retry` 模式。
- **预期收益**：失败可感知、可重试；三态口径与既有六页一致。
- **验证要点**：DevTools 断网或 mock 500，各页显示错误卡片与重试按钮；恢复后重试正常。

#### M-18 Next 端通讯录「重置 / 清除筛选」不清 URL 中的 `deptId`，刷新后筛选复活

- **编号**：M-18 ｜ **来源**：RNFEAT-06 ｜ **置信度**：已验证 ｜ **行为变更**：是（修正）
- **类别**：缺陷风险、跨端漂移
- **问题位置**：`apps/next/src/features/org/directory-page.tsx:117-120、326-340`；对照 `apps/react/src/features/org/directory-page.tsx:148-149、334-337`
- **影响范围**：Next 端 `/org/directory`（含从组织架构图谱带 `?deptId=` 跳入）
- **风险说明**：React 端两处都调 `syncDeptIdToUrl(null)`；Next 端只写 store 不清 URL。清筛选后地址栏残留 `?deptId=xxx`，刷新或分享该链接时首帧 effect 把 `deptId` 写回 store——用户点了「重置」，刷新一下筛选又回来了。
- **优化建议**：Next 端两处补 `syncDeptIdToUrl(null)`，与 React 逐行对齐。
- **预期收益**：两端行为一致，「清除」语义真正生效。
- **验证要点**：从图谱跳入带 `deptId` → 点重置 → 地址栏回到 `/org/directory`；刷新后无组织筛选。

#### M-19 api-client 信封解析的 `JSON.parse` 无容错，非 JSON 响应抛裸 `SyntaxError`

- **编号**：M-19 ｜ **来源**：RNINFRA-06 ｜ **置信度**：已验证 ｜ **行为变更**：否（仅错误路径归一）
- **类别**：错误处理
- **问题位置**：`apps/react/src/lib/api-client.ts:226`、`apps/next/src/lib/api-client.ts:157`、`apps/next/src/lib/server-fetch.ts:90-91`
- **影响范围**：React / Next 全部 API 调用；网关 / 代理返回非 JSON 错误页时（502 / 504 HTML、CDN 拦截页）
- **风险说明**：`JSON.parse(text)` 无 try-catch，非 JSON 响应抛裸 `SyntaxError`，绕过 `ApiClientError` 归一化。下游所有 `error instanceof ApiClientError` 分支（登录页错误码映射、登出分类日志、页面错误提示）失配，用户可能看到英文解析器报错。
- **优化建议**：把 `response.text()` + `JSON.parse` 包进 try-catch：解析失败且 `!response.ok` 时按状态码构造 `ApiClientError`；解析失败但 `response.ok` 时抛 `ApiClientError(502, "BAD_ENVELOPE")`。三处同改，或收敛进 `api-shared.ts`。
- **预期收益**：网关故障时显示统一中文错误、页面错误态正常渲染。
- **验证要点**：mock 返回 HTML 的 `/api/users`，列表页显示错误占位而非白屏 / 英文报错。

#### M-20 公告详情抽屉「加载更多」实为「下一页替换」，名单永不累加（React / Next）

- **编号**：M-20 ｜ **来源**：RNFEAT-04 ｜ **置信度**：已验证 ｜ **行为变更**：是
- **类别**：缺陷风险（UI 语义）
- **问题位置**：`apps/react/src/features/notice/notice-detail-drawer.tsx:110-129、363-382`；Next 同构
- **影响范围**：两端公告详情抽屉的已读 / 未读名单
- **风险说明**：`entries` 只取当前页，`loadMore` 使 `page + 1` 后整页名单被**替换**为下一页 10 条，第 1 页内容消失；无页码指示，翻到末页只能重开抽屉。按钮文案与实际行为不符。
- **优化建议**：二选一——① 文案改为「下一页」并加「第 x / y 页」指示（不改数据流，代价最小）；② 真正累加（维护已加载页数组拼接）。
- **预期收益**：消除「点了加载更多反而换了内容」的困惑。
- **验证要点**：未读 25 条时点「加载更多」：方案 ① 显示第 2 页并有页码；方案 ② 名单变为 20 条。

#### M-21 `useOverlayState` 整对象作依赖，columns / 回调每次渲染重建（React / Next）

- **编号**：M-21 ｜ **来源**：RNFEAT-10 ｜ **置信度**：已验证（实读 HeroUI `use-overlay-state.js`） ｜ **行为变更**：否
- **类别**：性能瓶颈
- **问题位置**：`apps/next/src/features/users/users-page.tsx:181、498-501`（`[userDialog]`、多行的 `[resetPwdDialog, deleteDialog, statusDialog]`）、`apps/react/src/features/menus/menus-page.tsx:128、144`、Next `menus-page.tsx:129、145`；对照 `apps/react/src/features/users/users-page.tsx:180-182`（已收敛到 `[userDialog.open]` 并有注释说明规则）
- **影响范围**：Next 用户管理页、两端菜单管理页
- **风险说明**：`useOverlayState()` 的方法引用稳定，但 hook **每次渲染返回新对象字面量**。把整对象放进依赖数组使 `useMemo` / `useCallback` 每渲染失效：columns 数组（10+ 列闭包）重建 → 表格列模型重算 → 全表单元格重渲染，任何一次键入搜索词都触发。`users-page.tsx:180-182` 的注释已把规则写明并收敛到 `[userDialog.open]`，上述四处是漏网点。
- **优化建议**：四处依赖统一改为 `.open` / `.setOpen` 等稳定方法引用。
- **预期收益**：输入搜索词、开关弹窗时不再整表重建。
- **验证要点**：React DevTools Profiler 对比输入搜索词时表格区域不再全量重渲染；各弹窗开合回归。

#### M-22 Next 端六处未对齐 React 基准的表现差异（同源于平移后未同步）

- **编号**：M-22 ｜ **来源**：RNINFRA-03 / 04 / 05 + RNFEAT-07 / 08 / 09 ｜ **置信度**：均已验证 ｜ **行为变更**：是（对齐性修复）

| # | 差异 | 位置（Next） | React 基准 | 影响与风险 | 建议 | 验证 |
| --- | --- | --- | --- | --- | --- | --- |
| a | 命令面板缺「快捷链接」分组（文档站 / GitHub / 博客） | `layouts/components/command-menu.tsx`（无 `quickLinks`）；`app-sidebar.tsx:64`（`SIDEBAR_LINKS` 未导出） | `command-menu.tsx:206-230` 复用侧边栏链接 | `feature-matrix` 把该分组列为对齐口径，Next 无任何「已知差异」备案 | 平移 `quickLinks` 分组；或拍板接受缺失并登记 | `Ctrl+K` 搜「文档 / GitHub」出现快捷链接项 |
| b | 登录失败提示不做错误码本地化 | `app/(auth)/sign-in/page.tsx:96-98` | `routes/(auth)/sign-in.tsx:95-104`（`INVALID_CREDENTIALS` / `USER_DISABLED` → 本地化文案） | Next 一律展示后端英文 message 或笼统「登录失败」 | 平移错误码映射分支 | 输错密码后 toast 为中文 |
| c | 菜单错误提示不本地化，字典 key 齐备却零消费 | `features/menus/menu-api.ts`（无 `getMenuErrorMessage`）、`menu-form-dialog.tsx:280-282`、`menus-page.tsx:119` | `menu-api.ts:14-40` | Next 自家 `errors.json` 里 `errors.menus.*` 6 条 key 已存在但未接线；英文界面弹中文错误 | 移植 `getMenuErrorMessage` 并接线 | 切英文后删除带子菜单的节点，toast 为英文 |
| d | 时间列用无参 `toLocaleString()`，不随界面语言切换 | `users-page.tsx:370-385`、`roles-page.tsx:347`、`notices-page.tsx:442`、`notice-detail-drawer.tsx:217,356`、`logs-page.tsx:229`、`log-detail-drawer.tsx:102`、`account-info-card.tsx:56,65` | 统一 `formatDateTime(value, i18n.language)` | 界面切英文而浏览器为 zh-CN 时时间仍按中文格式；不同浏览器格式不一致，违背 §7.4 | 接入 `lib/format-date`（Next 已有 `format-date.test.ts`） | 切英文后各时间列为英文格式 |
| e | 菜单 `i18nKey` 前端校验比契约与自家服务端更严 | `menu-form-dialog.tsx:84-86`（`.min(1).regex(...)`） | `menu-form-dialog.tsx:86-91`（`refine(v === "" \|\| PATTERN.test(v))`） | Next 服务端与 Nest DTO 都接受空串（空 = 未设置），Next 前端却拦下——用户无法清空 i18nKey | schema 改为与 React 同款 `refine` | 编辑菜单清空 i18nKey 保存成功且详情返回 `null` |
| f | 路由标题静态映射缺 3 个 playground 页 | `lib/route-title.ts:18-62` | 三条路由均声明 `staticData.titleKey` | 菜单快照缺失时（刷新后菜单未返回、恢复标签）标题回退链断裂，标签显示骨架占位 | 补 `loaders` / `okr-tree` / `theme-switch-animation` 三条 | 清 sessionStorage 后刷新直入 `/playground/loaders`，标题正常 |

### 5.3 前端（跨端类型与演示场）

#### M-23 `api-types` 手写类型与契约漂移：四端四个形态

- **编号**：M-23 ｜ **来源**：VN-02 ｜ **置信度**：已验证 ｜ **行为变更**：否（纯类型追加）
- **类别**：重复逻辑、类型不安全
- **问题位置**：`apps/vue/src/lib/api-types.ts:194-231`（`User` 缺 `phone` / `tags`）、`:274-285`（`Dept` 缺 `childCount` / `postCount` / `userCount`）；`apps/react/src/lib/api-types.ts`（`User` 同样缺 `phone` / `tags`）；对照 `apps/nuxt/app/lib/api-types.ts:194-236`（最全）、`apps/next/src/lib/api-types.ts`；契约真源 `apps/nest/src/modules/users/users.service.ts:62-67`（`UserView` 自 v1.5.0 起返回 `phone` / `tags`）
- **影响范围**：React / Vue 两端消费 `User` / `Dept` 类型的全部代码
- **风险说明**：运行时实际收到这些字段但类型未声明，违反 AGENTS §12「API 类型与契约对齐、五端一致」。三份手写类型已漂移出四种形态，后续按任一份平移都会继续扩散。子报告此处自相矛盾（一处称 React 已声明、一处称缺失），主审核实结果如上。
- **优化建议**：以 Nuxt 端为准平移 `phone: string | null` / `tags: string[]` 到 React / Vue 的 `User`；以 React / Next 为准补 `Dept` 三个计数字段到 Vue / Nuxt。把「`api-types` 变更需多端同批」写进变更检查单。
- **预期收益**：类型与契约重新对齐。
- **验证要点**：两端 `type-check` 0 error（纯类型追加）。

#### M-24 loaders 演示墙 React / Next 端 60+ 个 motion 无限动画，含主线程逐帧 SVG 属性插值

- **编号**：M-24 ｜ **来源**：PG-01 ｜ **置信度**：已验证 ｜ **行为变更**：否（动画观感一致）
- **类别**：性能瓶颈
- **问题位置**：`apps/react/src/features/playground/loaders/loader.tsx:302-310`（morph 的 SVG `d` 属性逐帧插值）、`:418-427`（metaballs 的 `cx`）、`:215-225 / :362-390 / :547-560`（7 个 `setInterval`）；`loaders-page.tsx:107-116`（17 变体同屏）；对照 `apps/vue/src/features/playground/loaders/Loader.vue:589-791`（CSS `@keyframes` 等效）
- **影响范围**：React / Next 端 `/playground/loaders` 页面打开期间
- **风险说明**：18 个 Loader 同屏。transform / opacity 类走合成器，但 morph（`motion.path` 的 `d`）与 metaballs（`motion.circle` 的 `cx`）是 SVG 属性插值，必须主线程 rAF 逐帧计算，常驻 60fps；低端设备叠加页面其余内容可能掉帧。Vue / Nuxt 端同页为纯 CSS，主线程成本显著更低。失活时两端都能停，不是后台消耗。
- **优化建议**：morph 改用与 Vue 端同构的 `clip-path: polygon()` 关键帧，metaballs 的 `cx` 改为外层 `<g transform>` 位移动画。**注意 vendor 同步约束**——两文件头部明示「与上游保持一致」，偏离需在头部注释登记理由。
- **预期收益**：loaders 页主线程每帧 SVG 插值清零。
- **验证要点**：GUI 走查 17 变体动画观感；speed 滑块即时生效（React 端目前靠 `key={speed}` 重挂载，若改 CSS 需同批重估）；Performance 面板对比主线程帧耗时。

#### M-25 grid-reveal 无图状态的 rAF 循环永不自停，页面可见期间持续 60fps 重绘

- **编号**：M-25 ｜ **来源**：PG-02 ｜ **置信度**：已验证 ｜ **行为变更**：轻微（idle 呼吸动画帧平滑度略降，需确认）
- **类别**：性能瓶颈
- **问题位置**：`apps/react/src/features/playground/grid-reveal/grid-reveal.tsx:587-618`；四端同构（`apps/vue/src/features/playground/grid-reveal/GridReveal.vue:200-231` 等）
- **影响范围**：四端 `/playground/grid-reveal` 页面可见期间
- **风险说明**：受控进度区块与 idle 态常驻无图，此时 `target` 恒为自走值、`fired` 永不为 true，`stopped` 永不置位。每帧：递归 `walk` 创建约 360+ 个临时对象（60fps 下每秒 2 万+，GC 压力）+ ~180 次 `fillStyle` 拼接 + 整幅 canvas 重绘。IntersectionObserver 滚出视口即取消、有图路径完成后自停——属「可见期间常驻」而非泄漏，是设计内的等待动画。
- **优化建议**：无图静止态降帧——`target` 与 `split` 收敛到稳态后切换到 10～15fps 节流重绘，呼吸观感基本不变；不改变有图路径节奏。
- **预期收益**：页面可见期间该组件 CPU / GPU 占用降约 4～6 倍。
- **验证要点**：对比降帧前后 idle 态呼吸观感；有图揭示路径帧率与完成时机不变；`onRevealComplete` 仍按原条件触发。

### 5.4 工程面

#### M-26 CI 浅克隆导致 website 的 `lastModified` 与 sitemap `lastmod` 全量失真

- **编号**：M-26 ｜ **来源**：ENG-01 ｜ **置信度**：CI 路径已验证；EdgeOne 侧较可能 ｜ **行为变更**：否
- **类别**：缺陷风险（SEO 元数据）
- **问题位置**：`apps/website/source.config.ts:7`（`lastModified: true`）、`apps/website/app/sitemap.ts:21`、`app/docs/[[...slug]]/page.tsx:33-36`；`.github/workflows/ci.yml:127`（`actions/checkout` 未设 `fetch-depth: 0`）
- **影响范围**：文档站 sitemap `lastmod`、文档页「最后更新」、TechArticle JSON-LD `dateModified`
- **风险说明**：fumadocs-mdx 用 `git log` 逐文件取最近提交时间；浅克隆（默认 depth = 1）下 `git log` 只有 HEAD 一条——**所有文档页的 `lastModified` 都退化为最近一次 push 的时间**，且 exit 0、不报错、静默产出错误值。sitemap 全站同值等于信息量为零。EdgeOne Git 集成构建是否浅克隆未实测（多数平台默认浅克隆）。
- **优化建议**：`ci.yml` 的 checkout 为 website 组合（或全部）加 `fetch-depth: 0`；在 EdgeOne 项目设置中确认浅克隆行为。
- **预期收益**：sitemap `lastmod` 恢复真实逐文件时间，SEO 增量抓取信号有效。
- **验证要点**：`git clone --depth 1` 后在 website 目录构建，对比 `out/sitemap.xml` 各页 `lastmod` 是否全同；补 depth 0 后逐文件不同。

#### M-27 `ci.yml` / `check-locales.yml` / `clean-logs.yml` 无显式 `permissions` 声明

- **编号**：M-27 ｜ **来源**：ENG-02 ｜ **置信度**：已验证 ｜ **行为变更**：否
- **类别**：结构合理性（最小权限）
- **问题位置**：`.github/workflows/ci.yml:42`、`check-locales.yml:11`、`clean-logs.yml:26`；对照 `release.yml:27-28`（已正确声明 `contents: write`）
- **影响范围**：三个 workflow 的 `GITHUB_TOKEN` 权限面
- **风险说明**：未声明则落到仓库默认策略——若未收紧为只读，token 携带 write 全量权限。三者均为纯构建 / 脚本执行，只需 `contents: read`。另 `check-locales.yml` 缺 `timeout-minutes` 与 `concurrency`，`clean-logs.yml` 有 `concurrency` 但同样缺 `timeout-minutes`。防御性缺失，非现实可利用漏洞。
- **优化建议**：三个 workflow 顶层补 `permissions: { contents: read }`；`check-locales.yml` 与 `clean-logs.yml` 补超时，前者并补并发取消。
- **预期收益**：workflow 被改动（如依赖投毒）时 token 泄漏面收敛到只读。
- **验证要点**：改后各 job 正常执行，无 `Resource not accessible by integration` 报错。

#### M-28 Nuxt 端语言包一致性检查无 CI 入口，AGENTS §16 表述与实际不符

- **编号**：M-28 ｜ **来源**：ENG-03 ｜ **置信度**：已验证 ｜ **行为变更**：否
- **类别**：结构合理性（CI 覆盖缺口）
- **问题位置**：`.github/workflows/ci.yml:92-104`（Nuxt 矩阵仅 lint / typecheck / test / build）、`check-locales.yml:33-35`（只跑 Next）；`apps/nuxt/package.json`（`check-locales` script 已存在）
- **影响范围**：Nuxt / Vue 两端语言包的跨端一致性
- **风险说明**：`apps/nuxt/scripts/check-locales.mjs` 已实现逐 key 逐值比对并挂了 script，但 CI 没有任何入口调用它——Nuxt 语言包漂移只能靠本地手跑发现。Vue 端靠 `sync-locales` 生成式同步兜底。AGENTS §16「CI `check-locales.yml` 把关」对两端不成立。
- **优化建议**：`ci.yml` 矩阵为 Nuxt 加一行 `step: check-locales`（script 已存在，零新增代码）；同步校准 AGENTS §16 表述。
- **预期收益**：Nuxt 语言包漂移在 PR 阶段拦截。
- **验证要点**：Nuxt 端临时删一个 locale key，`pnpm check-locales` 应 exit 1；CI 加行后该 job 绿。

---

## 6. 低

> 格式：每条 3 行。未标「行为变更：是」的均为不改可观测行为。

### 6.1 服务端

**L-1 `clean-logs` 脚本单条 `DELETE` 不分批，与 Nest 的分批清理机制不一致**（DATA-05；已验证）
- 位置：`apps/next/scripts/clean-logs.mjs:40-46`、`apps/nuxt/scripts/clean-logs.mjs` ｜ 影响：CI `clean-logs.yml` 手动补跑时的共享库 `logs` 表
- 风险：日志积压数万条时单条 `DELETE … WHERE created_at < …` 长时间持锁；对照 `apps/nest/src/modules/logs/log-cleanup.service.ts` 按批 1000 循环。清理入口共三个（Nest cron + 两个脚本），语义相同但锁窗口不同——子报告 BIZ-18 称「仅 Nest 一个入口」系 grep 范围漏了 `scripts/` 目录
- 建议：脚本套 `LIMIT 1000` 循环对齐 Nest；或只保留 Nest cron 一个入口 ｜ 收益：大积压锁窗口收敛 ｜ 验证：构造 5000 条过期日志跑脚本，分批执行且总数清完

**L-2 `seed.ts` 无整体事务，失败留中间态（幂等可自愈）**（DATA-06；已验证）
- 位置：`apps/nest/src/db/seed.ts:50-447` ｜ 影响：全新库初始化、e2e `global-setup`
- 风险：角色 / 用户 / 菜单 / 字典各段独立提交，中途失败留下部分种子；因 `resolveSeedId` + `onConflictDoNothing` 的幂等设计，重跑可自愈，实际风险仅「到重跑前处于半初始化态」
- 建议：`seed()` 主体套 `db.transaction`（各步骤改透传 `tx`） ｜ 收益：种子写入原子化 ｜ 验证：全新 schema 跑 seed 成功；中断后重跑结果一致；`nest-e2e` job 绿

**L-3 Nest 无优雅关闭、未挂 helmet**（DATA-04 + AUTH-13；已验证）
- 位置：`apps/nest/src/main.ts`（无 `enableShutdownHooks`）、`apps/nest/src/db/client.ts:21-33`（`pg Pool` 从不 `end()`）；全 `src` 无 `onApplicationShutdown` ｜ 影响：Render 每次部署 / 重启
- 风险：进程直接被杀，在途请求硬切、`max 10` 连接靠 TCP 断开由服务端超时回收，每次发版有短暂中断窗口；无 CSP / HSTS 等安全响应头（纯 API + CORS 白名单下攻击面小，属纵深缺失）
- 建议：`enableShutdownHooks()` + `onApplicationShutdown` 中 `await pool.end()`（零依赖）；helmet 以最小配置引入须按 §18 第 10 条评审 ｜ 收益：滚动更新时在途请求处理完再退出 ｜ 验证：本地 `kill -SIGTERM` 观察有序退出；e2e 全绿

**L-4 refresh 并发竞态：同一 refresh token 可被并发兑换出两条会话，且无重放检测**（AUTH-05；已验证）
- 位置：`apps/nest/src/auth/auth.service.ts:352-412`、`apps/next/src/lib/server/auth/session.ts:382-452`、`apps/nuxt/server/lib/auth/session.ts:373-443` ｜ 影响：三端刷新链路
- 风险：「查表 → 校验 → 事务删旧插新」无行锁或条件删除，两个并发请求携同一 token 时第二个 `delete` 影响 0 行后 `insert` 照样成功；轮换无「已轮换」标记，令牌泄露后无法通过旧令牌复用感知滥用，只能等 30 天过期或改密
- 建议：收敛竞态可用 `DELETE … WHERE token_hash = $1 RETURNING` 条件删除替代「先查后删」（不改行为）；对齐 OAuth BCP 的家族撤销需加状态列（Schema 变更，须走契约评审） ｜ 收益：并发双发消除 ｜ 验证：并发 10 路同 token 刷新仅 1 路 200

**L-5 refresh 入口 catch-all 把数据库故障也归一为 401**（AUTH-06；已验证；行为变更：是）
- 位置：`apps/nest/src/auth/auth.service.ts:406-411`、`apps/next/src/lib/server/auth/session.ts:445-451`、`apps/nuxt/server/lib/auth/session.ts:436-442` ｜ 影响：三端刷新
- 风险：整个流程包在单个 `try { … } catch { throw 401 }` 里，唯一索引冲突（H-1）、DB 连接故障、事务失败全部伪装成「refreshToken 无效」——客户端把用户踢到登录页，且无 500 日志可查
- 建议：仅对验签失败 / 托管记录不存在 / `ver` 不一致三类抛 401，其余重新抛出走 500 路径 ｜ 收益：DB 故障在日志中可见 ｜ 验证：人为断库确认返回 500 且有日志；过期 / 伪造 token 仍 401

**L-6 头像上传链路四处加固点（三端一致或两端一致）**（AUTH-07 / 08 / 10 / 16；已验证）

| # | 问题 | 位置 | 建议 | 行为变更 |
| --- | --- | --- | --- | --- |
| a | 换头像跨扩展名时旧 Storage 对象不清理，公开 bucket 积累孤儿文件（每用户最多 2 个） | `apps/nest/src/account/account.service.ts:225-234`、`avatar-storage.service.ts:74-94`；Next / Nuxt 同构 | 上传成功后按其余两个扩展名尽力 `removeObject` | 否 |
| b | Nest 超限返回 413 且错误码落 `INTERNAL_ERROR`；两端返回 400 `AVATAR_FILE_TOO_LARGE`——三端状态码、错误码、文案均不一致 | `apps/nest/src/account/account.controller.ts:74`、`common/filters/http-exception.filter.ts:37-78` | 过滤器为 413 增加 code 归一（契约需确认该错误码允许出现在 413 上） | 是 |
| c | 两端先 `arrayBuffer()` 读满内存再校验 2MB（Nest 的 multer 在读入前拦截） | `apps/next/src/app/api/account/avatar/route.ts:24-30`、`apps/nuxt/server/api/account/avatar.post.ts:15-25` | 先校验 `file.size` 再读内容 | 否 |
| d | MIME 白名单只信客户端声明的 `Content-Type`，无文件魔数校验 | 三端 `avatar-storage*.ts`（如 `apps/nest/src/account/avatar-storage.service.ts:47-68`） | 按扩展名做魔数前缀嗅探，不符 → 400。Supabase 按上传的 contentType 回源，无存储型 XSS，主要是防公开 bucket 被当作任意文件托管 | 是 |

- 验证：a) png → jpg 后 `storage.list` 仅剩一个对象；b) Nest 上传 3MB 确认 code 非 `INTERNAL_ERROR`；c) 3MB 仍 400；d) 伪装 `image/png` 的文本文件被拒

**L-7 登录 `username` 处理口径漂移：两端服务端 trim，Nest 原样匹配**（AUTH-09；已验证；行为变更：是）
- 位置：`apps/next/src/app/api/auth/login/route.ts:51`、`apps/nuxt/server/api/auth/login.post.ts:50`；对照 `apps/nest/src/auth/dto/login.dto.ts`（无 `@Transform`） ｜ 影响：仅非 UI 客户端（`" admin"` 在两端可登录、在 Nest 401）
- 风险：mechanisms §12 已确立「trim 后的值才参与比较」，但只落在用户写操作的 DTO 上，登录 DTO 未跟上
- 建议：Nest `LoginDto.username` 补 `@Transform(({ value }) => value?.trim())` ｜ 收益：三端登录一致 ｜ 验证：`" admin"` + 正确密码在 Nest 返回 200；纯空格串仍拒绝

**L-8 Next proxy matcher 的排除前缀无词边界**（AUTH-14；已验证）
- 位置：`apps/next/src/proxy.ts:206-212`（`/(?!api|_next|favicon|logo|apple-touch|…)`） ｜ 影响：全站路由守卫覆盖面
- 风险：`/faviconbar`、`/logo-demo` 等以这些词开头的页面路径不会进入 proxy。当前路由表无此类受保护页面，无现实绕过；未来新增会静默失去守卫
- 建议：静态资源排除项收紧到具体文件或加词边界，并注释「新增受保护页面不得命中排除前缀」 ｜ 收益：守卫覆盖面不再依赖路径命名约定 ｜ 验证：`/sign-in`、`/users` 守卫行为不变；`/favicon.ico` 直出

**L-9 注释与实现不一致清单**（AUTH-15 + DATA-08 + RNFEAT-15① + VN-07；已验证）

| 位置 | 注释说法 | 实际 |
| --- | --- | --- |
| `apps/nest/src/common/guards/auth-throttler.guard.ts:24` | 「main.ts 必须先 `app.set('trust proxy', 1)`」 | `main.ts:27` 为 `3`（mechanisms §43 取证定值）；按注释回改会复现限流桶被边缘 IP 抖散的事故 |
| `apps/nest/src/auth/auth.service.ts:90` | 「旧 token 无 `ver` 视为 0」 | `payload.ver` 为 `undefined` 时**跳过**校验；等价仅因签发端恒带 `ver` |
| `apps/nest/src/db/schema/notice.schema.ts:134` | 「`recipientId` 为 null 的广播消息（预留）」 | 该列 `notNull()`，广播语义不可行 |
| `apps/nest/src/db/schema/logs.schema.ts:6-9` | 「日志清理如需启用，另行实现」 | `log-cleanup.service.ts` 已实现（env 驱动每日清理） |
| `apps/next/src/features/dicts/dict-item-form-dialog.tsx:207` | 「上限与后端 `@Length(1,50)` 对齐」 | 常量 `I18N_KEY_MAX_LENGTH = 100` |
| `apps/nuxt/app/features/org/PostMembersDrawer.vue:28` | 「与岗位在职人员抽屉一致」 | 本组件即岗位在职人员抽屉（自我指涉）；Vue 端原文为「与角色关联用户抽屉一致」 |

- 建议：逐条改为与现状一致 ｜ 收益：消除误导（含第一条的线上操作风险） ｜ 验证：纯注释改动

**L-10 字典类型删除的引用校验与物理删除间存在 TOCTOU，且 FK CASCADE 与「有项即阻断」语义矛盾**（BIZ-11；已验证）
- 位置：`apps/nest/src/modules/dict/dict.service.ts:165-187`；Next / Nuxt 同构；`apps/nest/src/db/schema/dict_items.schema.ts`（`onDelete: 'cascade'`） ｜ 影响：三端字典类型删除
- 风险：先 count 校验再删除、无事务——并发窗口内新建的字典项会随类型删除被 CASCADE 静默清除，与业务语义相反。窗口极窄
- 建议：count 校验移入事务并在事务内删除（缩窗口，不能根除）；cascade 改 RESTRICT 需迁移，不建议现在做 ｜ 收益：消除并发静默删除路径 ｜ 验证：并发「新建 item + 删除 type」脚本，新 item 存活且删除返回 409

**L-11 组织拖拽排序在事务内逐条 `UPDATE`（最多 200 条 / 请求）**（BIZ-12；已验证）
- 位置：`apps/nest/src/modules/org/depts.service.ts:581-591`、`apps/next/src/lib/server/depts-service.ts:694-704`、`apps/nuxt/server/lib/depts-service.ts:692-701` ｜ 影响：三端组织树拖拽
- 风险：200 项即 200 条串行 UPDATE，单事务持锁时间随项数线性增长。当前单次拖拽通常几十项，影响小
- 建议：改为单条批量语句（`update … from (values …)` 或 CASE 表达式），事务边界不变 ｜ 收益：往返从 O(n) 降为 1 ｜ 验证：排序后树结构与 `sort` 值一致；环检测不变

**L-12 日志批量删除的 `ids` 无数量上限**（BIZ-13；已验证；加上限则为行为变更）
- 位置：`apps/nest/src/modules/logs/logs.controller.ts`（`ParseArrayPipe` 无 max）、`logs.service.ts:117-142`；Next / Nuxt 同构 ｜ 影响：三端日志批量删除
- 风险：构造上千个 id 时生成巨型 `IN` 子句，校验与删除各扫一次；对照 dept sort 有 `@ArrayMaxSize(200)`。管理端操作、UI 多选有限
- 建议：对齐加上限（如 200），或保持现状仅登记 ｜ 收益：防大事务 ｜ 验证：上限内行为不变

**L-13 Nest `read-stats` 绕路归一单字段；`directory` 排序白名单在函数体内每次重建**（BIZ-14；已验证）
- 位置：`apps/nest/src/modules/notice/notice.service.ts:1104-1114`、`apps/nest/src/modules/org/directory.service.ts:68-75` ｜ 影响：Nest 可读性
- 风险：构造全 null 假 row 传入 `toDirectoryEntryView` 只为取 `.employmentStatus`，掩盖真实意图；`SORTABLE` Set 每次调用重建，与同仓其它 service 的模块级常量惯例不一致
- 建议：改用 `normalizeEmploymentStatus(row.employmentStatus)`；`SORTABLE` 提为模块级常量 ｜ 收益：可读性、一致性 ｜ 验证：`read-stats` 返回值不变；type-check 通过

**L-14 Nest 服务端类型逃逸集中在三类写法**（BIZ-15 + 主审横切；已验证）
- 位置：`detail: … (detail as any)`（`dict.service.ts:65`、`menus.service.ts:272`、`notice.service.ts:126`、`depts.service.ts:140`、`posts.service.ts:97`、`roles.service.ts:130`、`users.service.ts:289`）；`handleUniqueError(err: any)`（5 处）；`dir((users as any)[sortCol])`（`users.service.ts:455`、`notice.service.ts:459`、`depts.service.ts:341`、`posts.service.ts:160`、`directory.service.ts:79`）；`activeWhere(extra?: any)`（`users.service.ts:298`） ｜ 影响：Nest 全部模块
- 风险：Nest 端 18 处显式 `any`（其余五端合计 2 处且仅在注释）。排序列有 `SORTABLE` 白名单（无注入风险），仅静态检查缺口；同仓 `logs.service.ts:205` 的同款函数已不用 `as any`，证明可去
- 建议：`detail` 直传（jsonb 列接受 `unknown`）；`handleUniqueError(err: unknown)` + `err as { constraint?: string }` 收窄；排序列用 `Record<string, PgColumn>` 映射替代 `as any` ｜ 收益：类型安全一致 ｜ 验证：Nest type-check 0 error

**L-15 用户 / 角色列表的 `count` 与数据页非同一事务**（RBAC-05；已验证）
- 位置：`apps/nest/src/modules/users/users.service.ts:447-467`、`roles.service.ts:153-165,264-289`；Next / Nuxt 同构 ｜ 影响：三端分页总数
- 风险：两条独立自动提交查询，其间发生创建 / 删除时 `total` 与 `data` 可相差一行。管理后台低频写，属可接受的常见实现
- 建议：维持现状并补一行注释说明取舍，防后续误判为缺陷 ｜ 收益：明确已知取舍 ｜ 验证：无

**L-16 用户列表 / 详情 `SELECT *` 取出 `password_hash` 后在内存剔除**（RBAC-06；已验证）
- 位置：`apps/nest/src/modules/users/users.service.ts:457-459,482-485`、`apps/next/src/lib/server/users-service.ts:264-266,287-289`；Nuxt 同构 ｜ 影响：三端用户列表与详情
- 风险：逐端核对返回体**均无泄漏**。仅敏感列无必要地进出缓冲区；users 表未来加敏感列时会被 `SELECT *` 外带，靠 `toView` 白名单兜底
- 建议：改显式列清单，从源头不取 `passwordHash` / `tokenVersion` ｜ 收益：加列时无需再核对剔除逻辑 ｜ 验证：响应字节级不变

**L-17 Nest 的 `tokenVersion` 递增为「读旧值回写」，两端为 SQL 原子自增**（RBAC-07；已验证）
- 位置：`apps/nest/src/modules/users/users.service.ts:809-815,840-845`；对照 `apps/next/src/lib/server/users-service.ts:790-799,928-938` ｜ 影响：并发「重置密码 + 停用同一用户」
- 风险：Nest 两个事务可能基于同一旧值计算，最终只 +1（两端必 +2）。两条路径都清 refresh token，实际漏杀窗口仅「两操作之间新签发的 access token」且为秒级
- 建议：Nest 两处改为 ``sql`${users.tokenVersion} + 1` `` ｜ 收益：三端一致 ｜ 验证：重置 / 停用后旧 token 401；e2e 会话撤销用例绿

**L-18 删除角色 / 删除菜单 / `to` 唯一校验均为「先查后做」且并发错误未归一**（RBAC-09；已验证）
- 位置：`apps/nest/src/modules/roles/roles.service.ts:377-388`、`menus.service.ts:292-305,467-477`；Next / Nuxt 同构 ｜ 影响：三端并发删除 / 创建
- 风险：① 删除角色与「给该角色绑用户」并发时，新绑定行被 FK cascade 静默删除；② 删除菜单与 `add-child` 并发时 FK `restrict` 违反 → 原始 500；③ 并发创建同 `to` 时靠唯一索引兜底但报 500 而非 409。均为低频并发路径
- 建议：事务内对目标行 `FOR UPDATE` 后再校验与删除；FK / 唯一冲突统一映射业务码（与 M-7 的锁模式统一） ｜ 收益：并发路径错误码稳定 ｜ 验证：并发脚本复现；单请求路径不变

**L-19 角色 `description` 显式 `null` 的清空语义三端不一致（Nest 与契约 nullable 定义偏离）**（RBAC-10；已验证；行为变更：是）
- 位置：`apps/nest/src/modules/roles/roles.service.ts:355`（`?? existing.description`）；对照 `apps/next/src/lib/server/roles-service.ts:455-458`；契约 `openapi.yaml:881-884`（`nullable: true`） ｜ 影响：Nest `PUT /roles/{id}`
- 风险：Nest 的 `??` 使 `null` 也保留旧值，无法通过 API 清空描述；两端语义正确。四端 UI 不发 `null`，仅非 UI 客户端可观察
- 建议：Nest 改为 `=== undefined` 判别 ｜ 收益：与契约对齐 ｜ 验证：发 `description: null` 三端均返回 `null`

**L-20 Nest 框架级 400 的错误码兜底为 `INTERNAL_ERROR`**（RBAC-11；已验证；行为变更：是）
- 位置：`apps/nest/src/modules/users/users.controller.ts:71-80`（`ParseArrayPipe`）、`common/filters/http-exception.filter.ts:32-53` ｜ 影响：`DELETE /users` 缺 `ids` 等由框架管道抛出的 400
- 风险：过滤器对无业务 code 的异常保留初始值 → 响应 `{ code: 'INTERNAL_ERROR' }` 却是 400 状态码，语义误导。同场景两端返回 400 `INVALID_OPERATION`
- 建议：过滤器对 400 且无业务 code 的兜底改 `VALIDATION_ERROR`，或 controller 手写 `ids` 解析对齐两端 ｜ 收益：400 不再携带 500 码 ｜ 验证：`DELETE /users`（无 ids）返回 400 且 code 非 `INTERNAL_ERROR`

**L-21 `GET /permissions` 的 `EXPORT` 权限点 `label` 三端漂移，且 i18n 缺键放大为用户可见差异**（DATA-07 + AUTH-12 + RBAC-04；已验证）
- 位置：`apps/nest/src/db/schema/permissions.enum.ts:50`（`'导出'`）、`apps/next/src/lib/server/permissions.ts:50`、`apps/nuxt/server/lib/permissions.ts:50`（`'export'`）；消费方 `apps/react/src/features/permissions/permissions-page.tsx:36-42`（i18n 缺键时回退后端 label） ｜ 影响：四端权限管理页
- 风险：四端 i18n 均只配了 9 个键、缺 `features.permissions.items.EXPORT`——同一中文界面 React / Vue 显示「导出」、Next / Nuxt 显示英文 `export`。权限位逻辑三端一致，无安全问题
- 建议：推荐四端补 i18n 键（API 响应不变）；或 Nest label 改 `'export'` 对齐契约风格（属 API 变更） ｜ 收益：四端显示一致 ｜ 验证：四端 zh / en 两语言权限页 EXPORT 显示一致；`check-locales` 通过

### 6.2 前端

**L-22 api-client 业务请求无超时与取消机制**（RNINFRA-07 + VN-06；较可能；行为变更：是——新增超时失败路径）
- 位置：`apps/react/src/lib/api-client.ts:196-200`、`apps/next/src/lib/api-client.ts:126-131`、`apps/vue/src/lib/api-client.ts:214-218`、`apps/nuxt/app/lib/api-client.ts:223-227` ｜ 影响：四端全部数据请求
- 风险：除登出显式 `AbortSignal.timeout(5_000)` 外无超时；`useQuery` 未接入 TanStack 的取消通道，组件卸载 / 快速翻页时旧请求继续飞行。弱网 + 服务端挂起时 loading 遮罩常驻、写操作 submitting 无限持有，只能整页刷新。四端一致，非漂移
- 建议：`fetchApiRaw` 内合并调用方 signal 与 `AbortSignal.timeout(30_000)`；`useListQuery` 的 `queryFn` 透传 `query.signal`。四端同批 ｜ 收益：挂起请求有界 ｜ 验证：快速翻页抓包确认旧请求被 abort；代理注入挂起响应验证超时后错误提示

**L-23 `collapsed-menu` 折叠态子菜单 Popover 用裸 `useState` 控制开合（违反 §7.2 硬性规则）**（RNINFRA-08；已验证）
- 位置：`apps/react/src/layouts/components/collapsed-menu.tsx:66,105`、`apps/next/src/layouts/components/collapsed-menu.tsx:74` ｜ 影响：两端侧边栏折叠态
- 风险：全范围排查后的**唯一**违反项（tags-bar 右键菜单、notice-bell、theme-settings-drawer、command-menu 及 features 全部合规）。行为本身无 bug，属规范符合性
- 建议：改用 `useOverlayState()`，配合既有 120ms 延迟 timer ｜ 收益：浮层实现全站归一 ｜ 验证：hover 分组图标弹出子菜单、移出 120ms 后关闭

**L-24 React 端 `design-theme-store` 的 matchMedia 监听无移除路径、8 组 `localStorage` 读写无异常防护**（RNINFRA-09；已验证）
- 位置：`apps/react/src/stores/design-theme-store.ts:477-489`（匿名监听）、`:57-173`（读写无 try-catch）、`apps/react/src/main.tsx:27`（`createRoot` 之前同步调用） ｜ 影响：React 端主题初始化
- 风险：存储访问被禁（旧版隐私模式等）时异常发生在 React 渲染前 ⇒ 无错误边界兜底、直接白屏。Next 端 `theme-bootstrap.ts:15` 的内联脚本**有** try-catch。触发条件罕见
- 建议：读写统一包 try-catch 返回默认值（对齐 Next 端）；监听保存引用或注释「仅入口调用一次」约定 ｜ 收益：防御性对齐 ｜ 验证：DevTools 禁用 storage 后刷新应正常渲染默认主题

**L-25 头像 objectURL 缺卸载兜底释放；裁剪画布对大图有百 MB 级瞬时内存峰值**（RNFEAT-11；已验证）
- 位置：`apps/react/src/features/account/account-page.tsx:85-100`、`crop-image.ts:51-83`；Next 同构 ｜ 影响：两端「我的账户 → 头像裁剪」（Vue / Nuxt 三路径 revoke 完整）
- 风险：objectURL 覆盖了「关弹窗 / 换图」两条 revoke 路径，但组件卸载路径无 cleanup——裁剪弹窗开着时关闭标签，blob URL 常驻至整页刷新。另 4000×4000 原图产生约 5657² 画布 + 同尺寸 `getImageData`，瞬时约 240MB
- 建议：`useEffect(() => () => { if (imageSrc) URL.revokeObjectURL(imageSrc) }, [imageSrc])`；上传成功后把画布宽高置 0 加速回收（可选） ｜ 收益：堵住唯一泄漏路径 ｜ 验证：裁剪弹窗开着关闭标签再重开，Memory 面板 blob 不累积

**L-26 公告表单提交失败弹两个相同错误 toast**（RNFEAT-12；已验证）
- 位置：`apps/react/src/features/notice/notice-form-dialog.tsx:318-320,333-335`；Next `:264-266` ｜ 影响：两端公告新建 / 编辑失败
- 风险：同一 mutation 同时挂了 `onError: toast.danger(…)` 和 `toast.promise(…, { error })`，两条通道都执行。项目内其余表单都只有一条通道
- 建议：删除 mutation 的 `onError`（或去掉 `toast.promise` 的 error 段），文案不变 ｜ 收益：失败反馈从两个变一个 ｜ 验证：断网提交只出现一个错误 toast

**L-27 `super_admin` / 内置 admin 写保护规则多处手写，字面量与常量混用**（RNFEAT-13；已验证）
- 位置：`apps/react/src/features/users/users-page.tsx:95-102` 与 `user-form-dialog.tsx:181-187`（同一规则两份）；`"super_admin"` 字面量散落 `users-page.tsx:87,100`、`user-form-dialog.tsx:176,186`、`notices-page.tsx:105-106`，而 roles 系列用常量；`username === "admin"` 魔法值两处 ｜ 影响：React / Next 用户与公告模块
- 风险：规则演化需多点同步，漏一处即前后端口径漂移。后端为契约级强制，前端仅隐藏入口，非安全缺陷
- 建议：抽 `lib/user-protection.ts`（`isProtectedUser(user, operator)`），统一用常量 ｜ 收益：规则单点维护 ｜ 验证：保护用户隐藏入口、超管豁免的交互回归

**L-28 `permissions-page` 位掩码列排序依赖字符串隐式转数字；`notices-page` 重复订阅同一 store 切片**（RNFEAT-14；已验证）
- 位置：`apps/react/src/features/permissions/permissions-page.tsx:64`（`a.bits - b.bits`，`bits` 为 string）、`notice/notices-page.tsx:103-104`；Next 同构 ｜ 影响：两端权限页排序
- 风险：全仓按字符串位掩码处理（各处 `BigInt(item.bits)`），此处走 `-` 的隐式转换。当前权限位 ≤ 256 数值上碰巧正确；超过 `MAX_SAFE_INTEGER` 时排序即错且无编译期告警
- 建议：排序改 `BigInt(a.bits) - BigInt(b.bits)`；合并重复订阅 ｜ 收益：消除隐式转换 ｜ 验证：权限页按位值升序不变

**L-29 Next 端通知抽屉「查看我的公告」无 pending 态；密码校验测试用例集两端不同步**（RNINFRA-13；已验证）
- 位置：`apps/react/src/layouts/components/notice-bell.tsx:52,116-128` vs Next 同文件（无 `isOpeningMyNotices`）；`apps/react/src/lib/__tests__/password-validation.test.ts` vs Next（147 行差异） ｜ 影响：Next 通知抽屉；密码策略回归防护
- 风险：React 版导航期间禁用双按钮防重复点击，Next 直接 `router.push`（弱网可连点）；密码测试两端用例集不同，一端补边界用例另一端不跟随
- 建议：Next 补 `useTransition` 或本地 pending 态；密码测试以 React 版为准同步 ｜ 收益：交互反馈与回归防护对齐 ｜ 验证：Next 端点「查看我的公告」按钮呈 pending；`pnpm test` 通过

**L-30 死代码清单**（RNINFRA-10 + RNINFRA-11 + VN-03；均已验证）

| 位置 | 说明 | 建议 |
| --- | --- | --- |
| `apps/react/src/hooks/use-dialog-state.ts:9` | `useDialogState` 全树无调用，Shadcn UI 层级作废（2026-09-22）后的迁移残留 | 删除 |
| `apps/next/src/lib/menu-fetch.ts:32-37` | `fetchMenus()` 在 Next 全树仅剩定义无调用（菜单由 RSC 布局经 `findMenuTree` 注入）；JSDoc 让读者误以为客户端还会再拉一次 | 删除，保留 `CONSOLE_MENU_NODE` |
| `apps/vue/src/components/layout/ThemeSwitch.vue` | 无任何引用（Nuxt 端无此文件）；内部直接用 `useColorMode()` 绕过 store，若被误用会绕开主题揭示动画编排 | 删除 |
| `apps/next/src/lib/tabs-model.ts:21` | 一行复制残留的单行 JSDoc 与下方块注释重复 | 删除 |

- 验证：各端 `build` / `lint` / `test` 全绿

**L-31 `use-grant-tree` 的 `selectedItems` 用深层 `ref` 持有循环引用树节点**（VN-04；已验证）
- 位置：`apps/vue/src/features/roles/use-grant-tree.ts:196`、`apps/nuxt/app/features/roles/use-grant-tree.ts:195` ｜ 影响：两端角色授权抽屉
- 风险：`GrantMenuTreeItem` 含 `parent`（指回父节点）与递归 `children`，深层代理链互达整棵树；而三处写入路径均为**数组整体替换**，深层代理对更新语义毫无必要。菜单约百级节点，量级有限
- 建议：改 `shallowRef<GrantTreeItem[]>`（`expandedKeys` 同理） ｜ 收益：勾选 / 回显免去深层代理创建 ｜ 验证：全选 / 逐级勾选 / 保存载荷与改前逐字节一致

**L-32 `KeepAliveOutlet` 两个路径级映射无上限增长**（VN-05；已验证）
- 位置：`apps/vue/src/components/layout/KeepAliveOutlet.vue:214-231`（`hostCache` 只 set 不 delete）、`apps/nuxt/app/components/layout/KeepAliveOutlet.vue:61-105`（`componentNameByPath` 且整表写 sessionStorage） ｜ 影响：两端布局层
- 风险：保活缓存本身有 `max = 10` LRU（无泄漏），但路径 → 宿主组件 / 组件名映射随访问过的动态路由（如每条公告详情一个 path）线性增长，关闭标签不清理。单条目 100～300 字节，按每天 200 条详情估算一年约数 MB，属慢性增长
- 建议：`pruneTabs` 时顺带清理无对应标签的映射条目；Nuxt 端 sessionStorage 表加条目上限（如 200） ｜ 收益：映射表与标签集合同构 ｜ 验证：多标签开关往返后两表条目数与 `paths` 一致

**L-33 Next 端 code-block 页安装命令写着 `--filter better-admin-react`（本端包名是 `better-admin-next`）**（PG-03；已验证；行为变更：是——展示文案）
- 位置：`apps/next/src/features/playground/code-block/code-block-page.tsx:30` ｜ 影响：Next 端 `/playground/code-block` 展示文案
- 风险：react → next 平移时未随端改名，页面上其余源码链接均指向 `apps/next/`，自相矛盾；用户照抄会装错包
- 建议：改为 `pnpm --filter better-admin-next add -E motion prism-react-renderer`；把演示内文案的端名纳入平移核对 ｜ 收益：展示一致 ｜ 验证：`grep -rn "better-admin-react" apps/next/src/features/playground/` 清零

**L-34 Vue / Nuxt 端 theme-switch 页缺「卸载兜底摘除属性」（React 端有）**（PG-04；已验证；行为变更：是——对齐到 React）
- 位置：`apps/react/src/features/playground/theme-switch-animation/theme-switch-animation-page.tsx:676-681`（兜底）；`apps/vue/src/features/playground/theme-switch-animation/use-demo-theme-animation.ts:56-65`（仅模块级 `releaseTimer`） ｜ 影响：两端 theme-switch 页触发动画后约 1.65s 内切路由
- 风险：摘名属性挂在 `<html>`，React 端 effect cleanup 会兜底移除；Vue / Nuxt 只靠定时器自愈。窗口内下一次路由过渡缺少 `main-content` 独立快照组，页面切换动画被吞掉一次（观感级，属性随后自愈）
- 建议：`useDemoThemeAnimation` 内补 `onBeforeUnmount(() => document.documentElement.removeAttribute(DEMO_VT_ATTR))` ｜ 收益：四端行为一致 ｜ 验证：点触发动画后立即切路由，路由过渡正常播放

**L-35 Vue / Nuxt 端 okr-tree 页 fit 双 rAF 无失活取消**（PG-05；代码已验证；触发推演较可能）
- 位置：`apps/vue/src/features/playground/okr-tree/OkrTreePage.vue:75-104、117-121`；Nuxt 同构 ｜ 影响：两端关键字过滤后约 2 帧内切走再切回
- 风险：KeepAlive 失活是 DOM detach（元素仍在内存，ref 仍指向它），rAF 照常执行且测量全为 0 → `zoom` 被写成 1、`offset` 写成 `{0,0}`，切回时画布跳到 100% + 左上角。触发窗口 = 关键字输入后 320ms 内切页，概率极低
- 建议：fit 内层回调首行加 `if (!active.value) return`（`useDemoActive()` 已有） ｜ 收益：消除边缘观感缺陷 ｜ 验证：输入关键字后立刻切走再切回，画布保持离开前状态

**L-36 React / Next 端 github-activity 保留演示路径不可达的 GitHub API 拉取代码**（PG-06；已验证）
- 位置：`apps/react/src/features/playground/github-activity/github-activity.tsx:124-125`（外部端点）、`:134-211`、`:587-596`；Next 同文件 ｜ 影响：两端 CSP / 隐私审计
- 风险：vendor 自 rare-ui 的组件保留「传 `username` 即拉真实数据」路径，但演示页从不传（`needsFetch` 恒 false）；其 `.catch(() => {})` 是纯吞错。两处外部端点使安全评审产生「此组件会请求第三方」的误判成本
- 建议：维持 vendor 同步优先，仅补注释把「不可达」讲透；不建议删除（破坏与上游 diff 基线） ｜ 收益：审计不再误判 ｜ 验证：`grep -rn "username" apps/react/src/features/playground/github-activity/` 确认无调用方传入

**L-37 复制按钮失败静默吞错，用户无任何反馈（四端一致）**（PG-07；已验证；行为变更：是——失败路径新增反馈）
- 位置：`apps/react/src/features/playground/code-block/code-block.tsx:257-259`、`apps/vue/src/features/playground/code-block/CodeBlock.vue:126-128` ｜ 影响：四端 code-block 页 Clipboard API 被拒时
- 风险：catch 后直接 return，不置 `copied`、无提示——按钮毫无反应，用户无法区分「已复制」与「失败」。演示页成功率极高，属防御性缺失
- 建议：catch 分支临时置 `failed` 状态，让 `aria-label` / 按钮短暂显示「复制失败」（走既有 i18n） ｜ 收益：失败可感知、读屏用户可感知 ｜ 验证：mock `navigator.clipboard.writeText` 抛错，点击出现失败反馈

**L-38 fluid-orb 无 `webglcontextlost` 处理；编译失败早退路径少量 shader 未显式删除（四端一致）**（PG-08；代码已验证；运行时推演较可能）
- 位置：`apps/react/src/features/playground/fluid-orb/fluid-orb.tsx:134-201`、`apps/vue/src/features/playground/fluid-orb/FluidOrb.vue:132-199` ｜ 影响：四端 fluid-orb 页（4 个 WebGL 上下文 / 页）
- 风险：GPU 重置或上下文被浏览器驱逐后，rAF 循环继续对失效上下文 `drawArrays`（不崩但空转），不会自动恢复。早退路径每实例至多泄漏 2 个 shader，随上下文 GC 回收。正路径资源释放是亮点：`deleteProgram / deleteShader×2 / deleteBuffer` 全配对
- 建议：加 `webglcontextlost`（`preventDefault` + 停循环）与 `webglcontextrestored`（重建）；早退路径补 `deleteShader` / `deleteProgram` ｜ 收益：上下文丢失后不再空转且能自恢复 ｜ 验证：DevTools Graphics 面板手动触发 context lost，确认循环停止与恢复后画面重现

**L-39 端内重复：`mulberry32` 每端两份 × 4 端 = 8 份；Vue / Nuxt 端 github-activity 两组件重复同组工具函数**（PG-09；已验证）
- 位置：`apps/react/src/features/playground/github-activity/github-activity-data.tsx:12-24` 与 `grid-reveal/artwork.ts:2-14`（vue / nuxt 各同位置两份）；`apps/vue/src/features/playground/github-activity/GitHubActivity.vue:85-104` 与 `ContributionGrid.vue:45-58`；`GitHubActivity.vue:51-60`（默认 `formatDay` 每次调用新建 `Intl.DateTimeFormat`，React 端为模块级常量） ｜ 影响：四端 playground
- 风险：`mulberry32` 是确定性随机的唯一实现，8 份中任一份被单独改动即产生「两端热力图不一致、另两端 grid-reveal 不可复现」的静默漂移
- 建议：`mulberry32` 提升为各端 `features/playground/` 根部共享 utils；Vue / Nuxt 端把四个工具函数收进 `github-activity-utils.ts`（对齐 `animated-counter-utils.ts` 先例）；`formatDay` 提为模块级常量 ｜ 收益：8 → 4 份；漂移面收敛 ｜ 验证：同 seed 下两端热力图与 grid-reveal 出图逐像素一致

**L-40 Vue / Nuxt 端 playground 格式体系分叉，vue → nuxt 平移是全文件 diff 噪音**（PG-10；已验证）
- 位置：`apps/vue/.prettierrc.json`（双引号 + 分号 + 尾逗号）；`apps/nuxt`（未检出 prettier 配置） ｜ 影响：双端 playground 同步维护
- 风险：归一化比较证实两目录语义一致，但任何一次平移都产生全文件级格式 diff，淹没真实改动——本次审计即需归一化脚本才能确认无语义漂移。疑似仓库级配置差异，超出 playground 范围
- 建议：若 Nuxt 端有意走不同风格则登记即可；否则补齐 prettier 配置属仓库级决策 ｜ 收益：平移 diff 只含语义改动 ｜ 验证：补配置后 `lint` 0 error 且 playground 归一后 diff 不变

### 6.3 工程面

**L-41 React 与 Next 三处运行时依赖版本实际漂移，多处锁版方式不一致**（ENG-04；已验证）
- 位置：`apps/react/package.json:64-88`、`apps/next/package.json`；lockfile 实证：`react-hook-form` 7.86.0 vs 7.87.0、`zustand` 5.0.12 vs 5.0.15、`@tanstack/react-table` `^9.3.1` vs `9.3.1` ｜ 影响：React / Next 两端
- 风险：当前各 patch 行为一致，无现实差异；风险在两端独立升级时静默分叉（caret specifier 下 `pnpm update` 即漂移）。另有大量「值同式异」（`@tanstack/react-query`、`dompurify`、`drizzle-orm` 等一端精确一端 caret）；TypeScript 分叉为 5.6 / 5.8 / 5.9，ESLint 在 Nuxt 端为 10.x
- 建议：按既有「精确锁版一致」口径对齐三处 specifier；其余可在下次依赖批次顺手归一 ｜ 收益：消除静默分叉面 ｜ 验证：两端 `pnpm install --frozen-lockfile` 与 `test` 通过

**L-42 `sync-pulled-schema.mjs` 以精确字符串修补 drizzle-kit 产物，无命中断言**（ENG-05；已验证）
- 位置：`apps/next/scripts/sync-pulled-schema.mjs:24-56`；`apps/next/package.json`（`drizzle-kit: ^0.31.10` 为 caret） ｜ 影响：Next 端 `pnpm db:pull`
- 风险：5 组 `replaceAll` 按 0.31.10 的输出格式逐字匹配，drizzle-kit 升级后若格式变化则**全部静默不命中**——带着已知缺陷（含权限位 `mode: "number"` 精度丢失）的 schema 直接写入仓库。与 M-14 是同一流程的两处松动
- 建议：每组替换后加命中断言（未命中即 `exit(1)`），或把 `drizzle-kit` 收紧为精确锁版与 Nest 对齐 ｜ 收益：上游变化在 `db:pull` 时即暴露 ｜ 验证：人为改动一个匹配串，断言应触发

**L-43 环境变量与代码双向脱节**（ENG-06 + ENG-16；已验证）
- 位置与处理：

| 变量 | 端 | 现状 | 建议 |
| --- | --- | --- | --- |
| `SUPABASE_AVATAR_BUCKET` | Nuxt | `.env.example` 与 runbook §5.1 均列出，但**无任何代码读取**（`server/lib/avatar-storage.ts:16` 硬编码 `'avatars'`）——配了无效 | 让代码真读该变量，或从 example 与 runbook 删行 |
| `LOG_RETENTION_DAYS` | Nuxt | `scripts/clean-logs.mjs:30` 读取，`.env.example` 未列（Next / Nest 已列） | example 补一行 |
| `NEXT_MEM_CAP_MB` | website | `scripts/with-memory-cap.mjs:23` 读取，`.env.example` 未列 | example 补注释化的一行（仅本地调参） |

- 收益：模板与代码一一对应 ｜ 验证：diff 检查无真实值

**L-44 React 端 `index.html` 有无效 `key` 属性残留 + viewport 禁用缩放**（ENG-07；已验证；行为变更：是——恢复缩放）
- 位置：`apps/react/index.html:7、10-12`；对照 `apps/vue/index.html`（标准 viewport） ｜ 影响：React 端首屏
- 风险：`<meta key="title" …>`、`key="viewport"` 是 JSX 概念在静态 HTML 上的抄写残留（浏览器忽略，HTML 校验不过）；`maximum-scale=1.0, user-scalable=0` 禁止缩放，违反 WCAG 1.4.4，对低视力用户是实际障碍；Vue 端无此限制，两端不一致
- 建议：删两个 `key`；viewport 改为 `viewport-fit=cover, width=device-width, initial-scale=1.0` ｜ 收益：HTML 校验通过；恢复缩放能力 ｜ 验证：W3C validator 通过；移动端双指缩放恢复

**L-45 React / Next 的 `.npmrc: package-lock=true` 是孤立配置**（ENG-08；已验证；动机未明）
- 位置：`apps/react/.npmrc`、`apps/next/.npmrc`；产物 `package-lock.json` 被各端 `.gitignore` 忽略 ｜ 影响：两端本地 install
- 风险：每次 install 额外生成并维护一份 npm 格式 lockfile，仓库无任何消费者（CI 与 Vercel 都走 `pnpm-lock.yaml`），其余四端无此设置。若曾有平台依赖该文件请忽略本条
- 建议：确认无外部依赖后删除 ｜ 收益：六端配置面一致 ｜ 验证：`pnpm install --frozen-lockfile` 与 CI 全绿

**L-46 website 缺 `turbopack.root` 固定（Next 端同类问题已修）**（ENG-09；已验证）
- 位置：`apps/website/next.config.mjs:14-19`；对照 `apps/next/next.config.mjs:7-10` ｜ 影响：website 本地 dev / build
- 风险：仓库根一旦出现 `pnpm-lock.yaml`（误跑 install 残留），Turbopack 会把模块解析与文件监视范围扩大到整个仓库——Next 端已取证修复，website 用同一版本 Next 却未修
- 建议：补 `turbopack: { root: import.meta.dirname }`，注释从 Next 平移 ｜ 收益：两端配置对称 ｜ 验证：根目录造空 lockfile 后构建无「inferred workspace root」警告

**L-47 `release.yml` 将 `GITHUB_REF_NAME` 插值进 shell 命令**（ENG-10；代码已验证；利用可行性为推测级）
- 位置：`.github/workflows/release.yml:63-74` ｜ 影响：Release workflow
- 风险：tag 名与 `git describe` 产物被拼进 `execSync` 命令。利用前提是拥有推 tag 权限——该角色本可改 workflow，实际风险极低
- 建议：tag 加格式白名单（`/^v\d+\.\d+\.\d+$/`），一处校验同时消除插值风险与非法 tag 触发；range 参数加引号或 `--` 分隔 ｜ 收益：入口输入规范化 ｜ 验证：推 `vabc` 应在校验步失败且不产生 Release

**L-48 1.7MB 字体在五端各复制一份（约 8.7MB 入库），无生成 / 同步机制**（ENG-11；已验证）
- 位置：`apps/{react,vue,next,nuxt,website}/public/fonts/maple-mono-cn-regular.woff2`（md5 五份一致） ｜ 影响：仓库体积、字体升级流程
- 风险：图标有 `assets/logo/build-assets.py` 唯一真源，字体没有对应机制——将来升级字体时单端替换、其余四端遗漏的概率高，且无任何检查会发现。仓库 pack 26.73 MiB 中字体占约 8.7MB
- 建议：在 `build-assets.py` 中追加「从 `assets/fonts/` 分发到五端」步骤（与图标同模式），或在脚本中加五端 md5 一致性断言 ｜ 收益：字体升级单点操作 ｜ 验证：改真源后跑脚本，五端 md5 重新一致

**L-49 `check-locales.yml` 与 `ci.yml` 矩阵的 `next · check-locales` 在 PR 上重复执行**（ENG-12；已验证）
- 位置：`.github/workflows/check-locales.yml:7-9`、`ci.yml:83-85` ｜ 影响：每个 PR 的 CI 时长与额度
- 风险：`ci.yml` 矩阵已包含完全相同的步骤，两者在每次 PR 上各跑一遍（各一次 checkout + install）。纯冗余
- 建议：删除 `check-locales.yml`（`ci.yml` + gate 聚合已覆盖），顺带与 L-27 / M-28 一并处理 ｜ 收益：每 PR 少一个 job ｜ 验证：分支保护必需检查清单未单独引用它

**L-50 ESLint 关闭规则缺理由注释 + Next 端 `globalIgnores` 模板残留**（ENG-13；已验证）
- 位置：`apps/react/eslint.config.mjs:101`、`apps/next/eslint.config.mjs:101`（`"react-hooks/exhaustive-deps": "off"` 无注释）；`apps/next/eslint.config.mjs:20-37` ｜ 影响：两端 lint 有效性
- 风险：Nest 端关闭 `no-explicit-any` / `no-floating-promises` 均有理由注释，唯独 `exhaustive-deps` 关闭无说明——这是 React 生态最常暴露 effect 缺陷的规则。`globalIgnores` 里的 `.changeset` / `esm/*` / `jest.config.js` / `plopfile.js` / `tsup.config.ts` 是脚手架残留（仓库零命中）
- 建议：补注释说明取舍（理想路径是改 `warn` 观察存量告警数再分批清零）；清理模板残留 ｜ 收益：lint 配置反映真实取舍 ｜ 验证：`lint` 仍 0 error

---

## 7. 建议

**I-1 超长文件与函数有清晰的拆分边界（不改行为的纯移动）**（RNFEAT-16 + PG-11 + 主审横切；已验证）
- 主审用粗略解析统计 ≥ 80 行的函数，前端页面组件与三端服务端函数占绝大多数：

  | 行数 | 位置 |
  | --- | --- |
  | 727 / 722 | `apps/{react,next}/src/features/users/users-page.tsx` `UsersPage` |
  | 572 / 570 | `apps/{react,next}/src/features/dicts/dicts-page.tsx` `DictsPage` |
  | 560 | `apps/{react,next}/src/features/notice/notices-page.tsx` `NoticesPage` |
  | 533 | `apps/react/src/layouts/components/tags-bar.tsx` `TagsBar` |
  | 520 / 515 | `roles-page.tsx` `RolesPage` / `my-notices-page.tsx` `MyNoticesPage` |
  | 458 / 456 | `apps/{vue,nuxt}/…/roles/use-grant-tree.ts` `useGrantTree`（Vue SFC `<script setup>` 未计入此表） |
  | 399 / 372 | `apps/nest/src/db/seed.ts` `seed` / `scripts/demo-reset.ts` `main` |
  | 161 / 153 | `apps/next/src/lib/server/users-service.ts` `updateUser` / `apps/nest/…/users.service.ts` `update` |

- 建议的拆分线：① `user-form-fields.tsx`（组织关联块）+ 共享 `date-picker-field.tsx`（user / notice 两表单复用）；② `users-columns.tsx`（三段列定义约 300 行）；③ `role-grant-drawer` → `grant-tree.tsx`（勾选状态机）+ 抽屉壳。**Playground 的三个 500～800 行 vendor 文件不建议拆**（头部明示与上游保持一致便于同步，是有意取舍）
- 收益：契约变更只改一处；降低双端漂移面——本报告多条漂移正源于在近千行文件里手工平移
- 验证：拆分后 type-check / lint / 既有测试全绿，UI 无变化

**I-2 同端内的重复逻辑可下沉单源**（BIZ-17 + RBAC-12；已验证）
- 位掩码合法性校验 **6 份**：Nest `roles.service.ts:52-88` 与 `menus.service.ts:38-42,307-326` 各抄一份 `ALL_PERMISSION_BITS` + `assertValidBits`；两端 `roles-service.ts:67-90` 与 `menus-service.ts:364-389` 同样——`permissions.enum.ts` / `permissions.ts` 本就是天然单源却未承载
- 同端内两份逐字相同的函数：`buildDeptPathMap`（`apps/next/src/lib/server/notices-service.ts:253` 与 `posts-service.ts:62`，Nuxt 同）；`collectDeptSubtreeIds` / `resolveScopeUserIds` / `loadDirectoryExtras` / `toDirectoryEntryView` / `summarizeNoticeContent` 在 Next / Nuxt 各复制 2～3 份
- 建议：跨端三份属既定架构（独立全栈）不强行抽包；**同端内**的重复完全可消除——Nest 端把 `ALL_PERMISSION_BITS` 与 `assertValidBits` 下沉到 `permissions.enum.ts`，两端上移到 `permissions.ts`；Next / Nuxt 把范围解析等收敛到单一共享模块
- 收益：新增权限点从核对 6 处降为 1 处定义
- 验证：三端 type-check 0 error；`permissions: "1023" / "-1" / "1024"`（越界）三组值回归

**I-3 概览统计 15 个并行查询存在可合并项（三端一致）**（BIZ-16；逻辑已验证；等价性较可能）
- 位置：`apps/nest/src/modules/stats/stats.service.ts:88-145`、`apps/next/src/lib/server/stats-service.ts:102-146`、Nuxt 同构
- `countDailyByType('login', kpiSince)` 与 `countDailyByType('login', trendSince)` 对同表同 type 扫两遍（7 日是 30 日子序列）；`loginsToday` / `loginsYesterday` 与趋势序列同源。注释已备案「实时聚合、演示站规模小」
- 建议：仅保留 30 日一次聚合，7 日序列与今日 / 昨日计数由同一 Map 切分（昨日口径为 `[yesterdayStart, todayStart)` 半开区间，与按日计数日界一致可等价替换）。logs 表聚合 4 次降为 1 次
- 验证：改前后响应 JSON 逐字段相等（尤其跨日界的 `loginsYesterday`）

**I-4 Next / Nuxt 用户列表三次回填串行 `await` 可并行**（RBAC-13；已验证）
- 位置：`apps/next/src/lib/server/users-service.ts:277-280`、`apps/nuxt/server/lib/users-service.ts:278-281`（`attachDeptNames → attachPosts → attachRoles` 相互独立却串行）；Nest 同场景 `loadOrgExtras` 已用 `Promise.all`（`users.service.ts:403-407`）。另 Nest `roles.service.ts:281` 的 `findUsers` 多查一列未消费的 `createdAt`
- 建议：改并行（各查 Map 后一次性合并，与 Nest 形态对齐）；删冗余列
- 验证：列表响应字节级不变

**I-5 前端纯逻辑测试缺口（三端一致的覆盖缺口）**（RNINFRA-12 + RNFEAT-17 + VN-09；已验证）
- **XSS 防线无回归测试**：`sanitizeNoticeHtml` 是公告富文本（四端 `v-html` / `dangerouslySetInnerHTML` 的唯一入口，共 12 处消费点）的存储型 XSS 唯一防线，其 `FORBID_TAGS / FORBID_ATTR / USE_PROFILES` 配置四端均无任何测试——2026-11-18 批次一刚升级过 dompurify，升级时无守门
- **同构 hook 测试互为缺口**：React 端有 `create-list-store` / `use-list-query` / `tabs-model` / `keepalive-pool` 测试，Next 端全部缺失——M-16（`setFilters` 幂等漂移）正是「Next 端没有 `create-list-store` 测试」时静默发生的实证；反向 Next 有 `permission` / `route-access` / `route-title` / `format-date`，React 无
- **树工具与派生源零覆盖**：`menu-tree-utils.ts`（注释写明「便于单测」）、Vue / Nuxt 的 `collectKeepAlivePaths`（保活 include 集合的派生源）、`org-chart-layout.ts`
- 建议按价值排序：`sanitize`（断言 script / onerror / style / iframe 被剥离、常规标签保留）→ 把 React 端两个 hook 测试复制适配到 Next → `menu-tree-utils` → 纯函数批补。另：Vue / Nuxt 的 `use-list-query.ts` 把 `import { computed }` 放在文件末尾（VN-08），顺手移到顶部
- 收益：XSS 闸门与列表基建有回归守门；同构漂移在 CI 暴露

**I-6 把「同构漂移检测」做成 CI 步骤（根因级建议）**（主审归纳）
- 本次审计的 2 条严重 + 7 条高中，**7 条**与「同一逻辑多端手写」直接相关：S-1（同一缺陷被复制到三端）、S-2、H-1、H-2、H-3、H-4、H-5（一端改了、另一端没跟）；中级别另有 M-1、M-2、M-16、M-18、M-22 等——全部发生在 react ↔ next 或 Nest ↔ Next / Nuxt 的平移关系上，而现有 CI 对此**零覆盖**
- 主审量化：React ↔ Next 前端 190 个可配对文件中，归一化后完全相同 34 个、微小差异 115 个、**实质差异 41 个**（差异行 1428 / 30387，约 4.7%）——每次改 React 基准都要人工判断这 41 个文件里哪些差异是「预期平台差异」、哪些该跟
- 可行的低成本形态：① 一条 CI 脚本对 react ↔ next（排除已知平台差异清单）做归一化 diff，超出「已登记差异白名单」即失败；② 把 `feature-matrix` 与「react `staticData.titleKey` ↔ next `route-title` 映射表」这类可机械比对的口径做成断言；③ H-7 的三端 service 层同输入同输出断言
- 收益：把「靠人记得同步」变成「CI 拦截」

**I-7 CI 矩阵 21 个 job 逐 job 独立 install，同端可合并**（ENG-14；已验证）
- 位置：`.github/workflows/ci.yml:54-146` ｜ react 3 组合、vue 4、next 4、nuxt 4 各自完整 install 一次，全矩阵 21 次可压到 6 次
- 当前形态换来的是步骤级并行与失败隔离，是真实取舍。若额度敏感可改为每端一个 job 内顺序跑；若更看重并行反馈速度，维持现状亦合理
- 收益：冷缓存场景 CI 总安装次数 −71%

**I-8 Vue 端 `build` 顺序「先构建后类型检查」，与 React 相反**（ENG-15；已验证）
- 位置：`apps/vue/package.json`（`"build": "vite build && pnpm type-check"`）vs `apps/react/package.json`（`"build": "tsc && vite build"`）
- CI 语义正确（build 步失败即红），但本地类型错误时 dist 产物已生成才报错。建议对调为 `pnpm type-check && vite build`（`prebuild` 钩子仍先于两者，`sync-locales` 时序不受影响）
- 收益：类型错误不再产出半成品 dist；两端 build 语义一致

**I-9 数据库连接的 TLS 不校验服务端证书（三端一致，有注释备案的取舍）**（主审横切补充；已验证）
- 位置：`apps/nest/src/db/client.ts:23`、`apps/next/src/db/client.ts:36`、`apps/nuxt/server/db/client.ts:32`（均为 `ssl: { rejectUnauthorized: false }`）
- 传输加密但不对服务端做身份认证，理论上可被中间人。三端一致且有注释说明原因（云托管 PG 的证书链校验问题）；Supabase pooler 的证书由公共 CA 签发，实际上可校验
- 建议：可选加固——配置 CA 并开启校验（`rejectUnauthorized: true` + `ca`）。需评估证书轮换的运维成本，非紧迫项
- 收益：连接具备服务端身份认证

---

## 附录 A　主审横切扫描数据

**A.1 各端测试分布**（见 H-7 表格；脚本 `.zcode/audit/tools/scan.js`）

**A.2 空 catch 块**（块体仅空白或注释）：全库 29 处，逐个核对后**均为有注释说明的 best-effort**——服务端 7 处（Nest 1、Next 3、Nuxt 3：日志写入失败不影响响应、无 body 时 Cookie 兜底）、运维脚本 1 处、前端 21 处（`localStorage` / `sessionStorage` 不可用时降级为会话内生效、`JSON.parse` 容错、确认弹窗失败时保持弹窗打开并交由消费方提示）。无吞掉业务异常的空 catch。

**A.3 资源创建 / 释放配对**（脚本统计，四端合计）

| 资源 | React | Next | Vue | Nuxt | 结论 |
| --- | --- | --- | --- | --- | --- |
| `setInterval` / `clearInterval` | 4 / 4 | 4 / 4 | 4 / 4 | 4 / 4 | 配对 |
| `requestAnimationFrame` / `cancel` | 10 / 10 | 10 / 10 | 10 / 11 | 10 / 11 | 配对 |
| `addEventListener` / `remove` | 13 / 12 | 13 / 12 | 0 / 0 | 0 / 0 | React 多 1 处为 `matchMedia` 模块级一次性监听（L-24）；Vue 系走 `useEventListener` 自动清理 |
| `ResizeObserver` / `disconnect` | 4 / 7 | 4 / 7 | 2 / 4 | 3 / 8 | 配对（`disconnect` 计数含 IntersectionObserver 共用） |
| `URL.createObjectURL` / `revoke` | 1 / 2 | 1 / 2 | 1 / 1 | 1 / 1 | 配对（卸载路径见 L-25） |

**A.4 类型逃逸与遗留标记**：`@ts-ignore` / `@ts-expect-error` / `@ts-nocheck` **0 处**；`TODO / FIXME / HACK` **0 处**；`eslint-disable` 共 20 处均带理由；显式 `any`：Nest 18 处（见 L-14）、Vue / Nuxt 各 1 处（仅注释）、其余 0。

**A.5 HTML 注入点**：`dangerouslySetInnerHTML` / `v-html` 共 16 处——通知正文 12 处全部经 `sanitizeNoticeHtml`（四端配置逐字一致）；`apps/next/src/app/layout.tsx:61` 为静态主题引导脚本；`apps/website/components/seo/json-ld.tsx:12` 对 `<` 全量转义且数据来自构建期常量。**未发现未净化的注入点**。

---

## 附录 B　跨端漂移清单索引

| 漂移关系 | 条目 |
| --- | --- |
| Nest 已修 / 已优化，Next / Nuxt 未跟 | H-1、H-2、M-2 |
| Next / Nuxt 弱于 Nest（校验 / 错误处理 / 语义） | H-5、M-1、M-4、M-7、M-8、L-17、L-19、L-21 |
| Nest 偏离契约或弱于两端 | L-19（`description` null）、L-20（框架级 400 错误码）、L-21（`EXPORT` label）、L-7（登录 trim）、L-6b（413 错误码） |
| React 基准改了，Next 未跟 | S-2、H-3、H-4、M-16、M-18、M-22 a～f、L-33 |
| Vue ↔ Nuxt 分叉 | M-15、L-34、L-35、L-40、L-9 末行 |
| 四端类型声明各写一份 | M-23 |
| 同一缺陷被复制到多端 / 同端内重复手写 | S-1、H-6、I-2、L-27、L-39、L-48 |

---

## 附录 C　复核记录与对子报告的更正

主审对全部「严重 / 高」重新读源码确认，并对子报告做了如下更正（子报告原文保留在 `.zcode/audit/`，以本文为准）：

| # | 子报告 | 更正内容 |
| --- | --- | --- |
| 1 | RNFEAT-02 → S-1 | **影响面扩大**：原判「仅 React」，核实 Vue / Nuxt 端公告表单同样用 `useInfiniteQuery`、用户表单用 `useQuery`、共用同键 → 三端。**后果加重**：原判「岗位下拉为空」，用依赖本体复现确认公告表单是**渲染崩溃**（观察者构造期 `TypeError`）。**窗口更正**：原估 `staleTime` 60 秒，实测缓存过期后仍崩溃，真实窗口为 `gcTime` 5 分钟（停留用户管理页时无限） |
| 2 | RNFEAT-01 → S-2 | 维持原判，定级由「高」升为「严重」（常规路径必现 + 功能整体不可用 + 线上可复现） |
| 3 | VN-01 → M-15 | **归因更正**：原称触发源为「Nest 部署于 Render 免费层冷启动」，实际 Nuxt 的 `/api/menus` 由自身 serverless 接口提供、不经 Nest；触发条件成立但理由不同。定级「高」→「中」（需接口故障这一外部条件） |
| 4 | VN-02 → M-23 | 报告内部对「React 端是否含 `phone` / `tags`」自相矛盾，核实结果：React / Vue 缺 `phone` / `tags`，Vue / Nuxt 缺 `Dept` 计数字段 |
| 5 | RNINFRA | 称 react ↔ next 的 `api-types.ts`「`User` 字段集合一致」不准确——Next 多 `phone` / `tags`（见 M-23） |
| 6 | BIZ-18 | 称日志清理「全仓唯一入口」为 Nest cron 不准确——`apps/next/scripts/clean-logs.mjs` 与 `apps/nuxt/scripts/clean-logs.mjs` 另有两个入口（CI 手动触发），grep 范围漏了 `scripts/` 目录（见 L-1） |
| 7 | DATA-01 → M-2 | 定级「高」→「中」：影响限于 `updated_at` 元数据的展示与排序，不涉及业务数据正确性 |
| 8 | RBAC-01 + BIZ-09 → M-1 | 两位代理对同类「入参校验漂移」给了不同级别（高 / 中），合并后统一为「中」：仅非 UI 客户端可触达、无注入。会 500 与语义反转的 4 行标注为优先 |
| 9 | RNINFRA-02 → M-16 | 定级「高」→「中」：后果为一次多余请求与页码重置 |
| 10 | 主审新增 | H-7（两端服务端零自动化测试 + 契约冒烟盲区）、I-6（同构漂移检测进 CI）、I-9（TLS 证书校验）、附录 A 横切数据——子报告未覆盖的全局视角 |

---

## 附录 D　各范围覆盖情况

九份子报告各自附有「实际读过的文件」与「明确未读到的范围内文件及原因」清单，存放于 `.zcode/audit/`：

| 文件 | 范围 | 条数（原始） |
| --- | --- | --- |
| `AUTH.md` | 认证 / 会话 / 账户 / 安全基建 | 16 |
| `RBAC.md` | 用户 / 角色 / 菜单 / 权限 | 13 |
| `BIZ.md` | 通知 / 组织 / 字典 / 日志 / 统计 | 18 |
| `DATA.md` | 数据层 / 契约 / 脚本 | 9 + 三端 Schema 逐表对照表 |
| `RN-INFRA.md` | React / Next 前端基础设施 | 13 + 漂移清单 |
| `RN-FEAT.md` | React / Next 业务页面 | 17 + 漂移清单 |
| `VN-ALL.md` | Vue / Nuxt 前端 | 9 + 漂移清单 + 行为对齐抽查 |
| `PG.md` | Playground 四端 | 11 + 资源释放配对矩阵 |
| `ENG.md` | 工程面 | 16 + 依赖 / 环境变量对照表 |

原始合计 122 条，去重归并（跨报告重复 12 组）并吸收主审横切发现后为本文 **96 条**。

**明确未逐行审计的范围**：各端 `node_modules`（仅取证了 `@tanstack/query-core`、`@tanstack/vue-query`、`@nestjs/throttler`、`@nestjs/platform-express`、`fumadocs-mdx`、`theme-switch-animation` 的相关实现）；`pnpm-lock.yaml` 全文（仅核对 importers 与 overrides 段）；website `content/**` 的 MDX 正文（抽查 2 篇）；EdgeOne / Vercel / Render 控制台侧配置（平台侧无法从仓库取证）；线上数据库的实际数据与查询计划（本次为静态审计，未连库）。

---

## 附录 E　验证阶段的补充发现（2026-12-04）

正文 96 条均来自静态审计。搭建修复验证环境（本地隔离 PostgreSQL 17.6，Nest e2e 在其上实跑约 36 轮）时又发现 3 条测试稳定性问题，不属于原 96 条，补记如下；修复跟踪见 [`code-audit-fixes-2026-12.md`](code-audit-fixes-2026-12.md)。

| 编号 | 发现 | 定性 | 证据 |
| --- | --- | --- | --- |
| E-1 | `apps/nest/test/demo.e2e-spec.ts` 的 `kind=random` 用例把随机池硬编码为 `e2e_viewer` / `e2e_pool_admin` 两个用户名 | **测试断言缺陷，产品行为符合设计** | 产品的 random 池是「除 `super_admin` / `sys_admin` 外所有启用角色下的活跃用户」；`password.e2e-spec.ts` 创建的 `e2e_pwuser` 绑定同一 `e2e_viewer` 角色且用例结束后不清理，该文件先执行时它同样在池内。JSON reporter 记录的执行顺序显示：`demo` 先跑必过，`password` 先跑时失败或碰巧通过；探针统计 60 次随机登录的分布为 `e2e_pwuser` 11、`e2e_viewer` 17、`e2e_pool_admin` 32，与两级随机的理论值（25% / 25% / 50%）吻合。vitest 的文件顺序由上次耗时缓存决定，故时过时不过；单轮 5 次循环的失败概率约 76% |
| E-2 | Nest e2e 偶发 `TypeError: fetch failed / bad port` | **环境特异** | 本机 TCP 动态端口范围为 1024–15000（非 Windows 默认的 49152 以上），含 18 个 Fetch 规范禁止的端口；`createTestApp` 的 `listen(0)` 落到其上时 Node 内置 `fetch` 直接拒绝。CI 的 Linux runner 与默认配置的机器不会触发 |
| E-3 | Nest e2e 偶发 `Worker exited unexpectedly`，首个文件的用例全部停在 `pending` | **根因未明** | 约 36 轮中出现 2 次；vitest 4.1.12 的该错误不带退出码，Windows 应用程序事件日志无 node.exe 崩溃记录。另需注意：此情形下 JSON reporter 的 `success` 仍为 `true`，判定必须以退出码与用例总数为准 |
