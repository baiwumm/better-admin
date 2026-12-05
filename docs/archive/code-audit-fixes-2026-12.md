# Better Admin 审计修复开发文档（2026-12）

> **📦 已归档（2026-12-05）**：96 项主审计中 **88 项已修复、8 项整条待确认**；另有部分子项与 E-2 / E-3 补充发现。代码修复阶段已收尾，本文转为只读追溯；剩余决策项的当前状态统一由 [`code-review-backlog.md`](../code-review-backlog.md) 承接。
> **性质**：修复跟踪清单，配套审计报告 [`code-audit-2026-12-03.md`](code-audit-2026-12-03.md)（问题、位置、风险、收益的完整描述以该报告为准，本文不重复）。
> **基线**：分支 `fix/code-audit-2026-12`，自 `main` @ `e9a1e90`（v1.2.3）切出。
> **流程**：按优先级逐项修复 → 受影响端测试全绿 → 单项提交 → 本文打钩 → 下一项。方向不唯一或需决策的条目不在本分支动手，汇总在 §4 待确认。

## 0. 阅读说明

- **状态图例**：⬜ 未开始 ｜ ✅ 已修复并提交 ｜ ⏭ 不在本分支处理（原因见备注或 §4）
- **行为变化列即验收清单**：「是」的条目修复后可观测行为有变化，验收时逐条对照；「否」的条目外部行为不变。
- **提交对应**：每个提交的正文首行标注审计编号（`审计条目：X-n`），`git log --grep "审计条目：S-1"` 可定位。
- **多子项条目**（M-1、M-22、L-6、L-43）：状态列写明已处理的子项，其余进 §4。

## 1. 验证环境与通过标准

### 1.1 通过标准（每个提交前）

| 项 | 内容 |
| --- | --- |
| 单元测试 | 受影响端 `pnpm test` 全绿 |
| 类型检查 | 受影响端 type-check 0 error |
| 静态检查 | 改动文件 `eslint` 0 error（不带 `--fix`，避免副作用） |
| 服务端改动 | Nest：e2e 7 文件 34 用例全过；Next / Nuxt：在本地冒烟库上调用服务函数做行为探针（修复前复现、修复后通过，正常路径前后一致） |
| 阶段末 | 受影响端 `build` 通过 |

Next / Nuxt 两端服务端目前没有任何自动化测试（审计 H-7），因此本次对这两端的服务端改动一律用探针取证，并为纯逻辑修复补充入库的单元测试。

### 1.2 环境

- **数据库**：本地隔离 PostgreSQL 17.6 实例（`.zcode/pg/`，不入库），全程不连接 Supabase。Nest e2e 用 `e2e` schema；Next / Nuxt 探针各用一个独立冒烟库（迁移 + seed 照 Nest e2e 的 global-setup 流程）。
- **凭据边界**：探针环境变量显式注入本地连接串与假密钥，`SUPABASE_URL` 指向本机不可达端口；不读取任何项目 `.env`。
- **已知的环境噪声**（与代码无关，识别后重跑）：见 §3.0 的 E-2、E-3。

## 2. 速览

| 级别 | 条数 | 本分支修复 | 整条待确认 |
| --- | --- | --- | --- |
| 严重 | 2 | 2 | 0 |
| 高 | 7 | 7（H-7 第一阶段完成，后续按模块扩展） | 0 |
| 中 | 28 | 25（M-6 另有部分子项待确认） | 3 |
| 低 | 50 | 47（L-3、L-6、L-43 另有部分子项待确认） | 3 |
| 建议 | 9 | 7（I-6 第一阶段完成，后续扩大配对） | 2 |
| **合计** | **96** | **88** | **8** |
| 补充发现 | 4 | 2 | 2 |

> 数字随修复推进更新；以 §3、§4 各表的状态为准。

## 3. 跟踪清单

### 3.0 验证前置（审计报告之外的补充发现）

搭建验证环境时发现，不属于原审计 96 条，记入审计报告附录 E。

| 编号 | 问题 | 处理方式 | 行为变化 | 状态 |
| --- | --- | --- | --- | --- |
| E-1 | Nest e2e `demo-login random` 用例把随机池硬编码为两个用户名；共享 e2e schema 里 `password` 用例留下的同角色用户也在池内，文件执行顺序随 vitest 耗时缓存漂移时约 76% 失败 | 期望池按契约独立计算（启用角色去掉 super_admin / sys_admin，再去掉绑定 super_admin 的用户），并显式断言布景用户在池内、超管与演示管理员不在；仅改测试 | 否 | ✅ |
| E-2 | 本机 TCP 动态端口范围为 1024–15000（非 Windows 默认），含 Fetch 规范禁止的端口；测试应用 `listen(0)` 偶发落到其上，内置 `fetch` 报 `bad port` | 环境特异，不改代码；识别后重跑 | — | ⏭ |
| E-3 | Nest e2e 首个文件的 worker 偶发启动即退出，该文件用例全部未执行（约 36 轮出现 2 次，未取得退出码） | 根因未明，不改代码；以「退出码 0 且 34 用例全过」为唯一通过标准，识别后重跑 | — | ⏭ |
| E-4 | React / Vue / Nuxt 的 `toISOWithOffset` 对负的非整点时区使用 `floor(offset / 60)`，UTC-03:30 会被写成 -04:30，定时发布时刻漂移一小时 | 三端下沉 `notice-datetime.ts`，偏移先取绝对值再拆小时/分钟；组件复用纯函数并补负非整点时区回归用例 | 是：负非整点时区不再漂移 | ✅ |

### 3.1 严重

| 编号 | 问题 | 处理方式 | 行为变化 | 状态 |
| --- | --- | --- | --- | --- |
| S-1 | 公告表单与用户表单共用查询键但数据形态不同，先后打开致公告表单崩溃（React / Vue / Nuxt） | 公告表单的无限查询改用带 `infinite` 维度的键，三端同改 | 否 | ✅ |
| S-2 | Next 端公告定时发布必现 400 | 移植 React 端 `toISOWithOffset`，提交前转为带时区的 RFC3339 | 是：填写发布时间后提交由 400 变为成功 | ✅ |

### 3.2 高

| 编号 | 问题 | 处理方式 | 行为变化 | 状态 |
| --- | --- | --- | --- | --- |
| H-1 | Next / Nuxt 的 refresh token 无 `jti`，同秒重复登录 500 | 对齐 Nest：refresh 载荷加 `jti: nanoid()`（登录、演示登录、刷新三处） | 是：新签发的 refresh token 多一个 `jti` claim；同秒重复登录由 500 变 200 | ✅ |
| H-2 | Next / Nuxt 公告列表逐行统计已读率（N+1） | 平移 Nest 的 `computeStatsBatch` | 否：响应逐字段相等 | ✅ |
| H-3 | Next 端标签治理缺前缀豁免，公告详情标签被误关 | `pruneTabs` 补第二参数 `LOGIN_REQUIRED_PREFIXES` | 是：公告详情标签不再被治理误关 | ✅ |
| H-4 | Next 端公告接收人候选截断在首页 50 条 | 平移 React 端的无限查询 + 滚动加载（查询键带 `infinite` 维度） | 是：补齐滚动加载，候选不再截断 | ✅ |
| H-5 | Next / Nuxt 字典项 `i18nKey` 清空静默失效 | route 层不再把空串转成 `undefined`；service 用 `!== undefined` 判别 | 是：清空后保存生效 | ✅ |
| H-6 | 定时发布惰性触发的并发竞态与事务缺失 | 状态翻转改为原子条件更新并以受影响行数闸门通知写入；Next / Nuxt 两步包进事务；三端同改 | 否：正常路径一致，并发下不再重复或丢通知 | ✅ |
| H-7 | Next / Nuxt 服务端约 2.2 万行零自动化测试 | 第一阶段补 auth token / 密码策略 / 分页 / 公告状态守卫 26 个 service 测试；后续按模块扩展 | 否 | ✅（第一阶段） |

### 3.3 中

| 编号 | 问题 | 处理方式 | 行为变化 | 状态 |
| --- | --- | --- | --- | --- |
| M-1 | Next / Nuxt 路由层入参校验宽于 Nest DTO（17 处） | 17 处全部对齐：数组元素、日期、布尔、status、employeeNo、sort、label/icon/value、gender、查询枚举、组织 code/parentId；keyword/search 三端统一 trim | 是：非法输入统一 400，组织空串不再触发 FK 500，搜索口径一致 | ✅ |
| M-2 | `updatedAt` 自动维护仅 Nest 存在 | 两端 `schema.ts` 的业务表补 `$onUpdate`，并在 `sync-pulled-schema.mjs` 加补丁规则防被 pull 覆盖 | 是：两端原先漏掉的写路径开始刷新 `updated_at` | ✅ |
| M-3 | Nest 端 Drizzle SQL 日志恒开 | 改为 `NODE_ENV !== "production"`，与两端对齐 | 是：生产不再输出 SQL 日志 | ✅ |
| M-4 | Next / Nuxt 唯一冲突兜底把原始 DB 错误吞成无日志的 500 | 兜底分支重新抛出原始错误，交给统一 500 + 日志路径 | 否：响应体不变 | ✅ |
| M-5 | Nest 全局异常过滤器对所有 ≥400 响应写 error 日志 | 无 Authorization 的 401 不落库；无效令牌 401 仍保留；三端仅未捕获 500 落库 | 是：预期鉴权门槛不再刷 logs | ✅ |
| M-6 | Next proxy 每个页面请求重复读 menus 全表 | 只做纯去重：`getAllMenuPaths` 与 `findMenuTree` 共享同一次全量读取；不加缓存 | 否：查询数减少，判定不变 | ✅（①） |
| M-7 | 角色授权保存并发「全删全插」无行锁 | 事务内对角色行 `for("update")` 串行化，三端同改 | 是：并发保存由一方 500 变为串行成功 | ✅ |
| M-8 | 用户批量删除两端逐 id 校验（2N 次查询） | 平移 Nest 的批量版 `assertBatchOperable` | 是：两端接受重复 id；保护错误码优先级与 Nest 一致 | ✅ |
| M-9 | 催办站内信写入三端三种形态且无事务 | 统一为分批 1000 批量插入 + 通知与催办日志同事务 | 否：返回值不变 | ✅ |
| M-10 | 已撤回公告仍可催办、已发出的站内信不失效 | 三端 remind 仅允许 published；withdraw 同事务清理对应站内信；契约 v1.14.2 | 是：撤回后不再产生死通知 | ✅ |
| M-11 | 概览「组织数 / 岗位数」不排软删记录 | 两处 count 补软删过滤，三端同改 | 是：存在软删数据时数值变小 | ✅ |
| M-14 | Next / Nuxt 的 Schema 声明与真实库两处漂移 | 对本地冒烟库重跑 `db:pull` 流程并平移 Nuxt | 否：纯声明层 | ✅ |
| M-15 | Nuxt 端 `fetchMenus` 吞错，守卫误跳 403、重试界面成死分支 | 删除 `try/catch`，恢复与 Vue 同构的抛错语义（渲染层已有兜底） | 是：菜单接口故障时显示错误界面并可重试，不再误跳 403 | ✅ |
| M-16 | Next 端 `setFilters` 缺同值幂等守卫 | 平移 React 版的幂等分支，并把 React 版 `create-list-store` 测试适配到 Next | 是：同值筛选不再重置页码、不再多发请求 | ✅ |
| M-17 | React / Next 五个页面无错误态 | 按既有六页的 `ErrorContent` 模式补错误分支 | 是：接口失败时显示错误态与重试，不再伪装成空数据 | ✅ |
| M-18 | Next 端通讯录重置不清 URL 的 `deptId` | 两处补 `syncDeptIdToUrl(null)` | 是：重置后刷新不再复活筛选 | ✅ |
| M-19 | api-client 信封解析无容错 | `response.text()` + `JSON.parse` 包进 try-catch 并归一为 `ApiClientError` | 否：仅错误路径归一 | ✅ |
| M-20 | 公告详情「加载更多」实为「下一页替换」 | React / Next 改 `useInfiniteQuery`，已加载页按序累加；翻页仅按钮 pending | 是：名单不再被下一页替换 | ✅ |
| M-21 | `useOverlayState` 整对象作依赖致 columns 每次渲染重建 | 四处依赖改为稳定的方法引用 | 否 | ✅ |
| M-22 | Next 端六处未对齐 React 基准 | a 快捷链接分组、b 登录错误码本地化、c 菜单错误本地化、d 时间列本地化、e 菜单 `i18nKey` 校验放宽、f 路由标题补 3 条 | 是：均为对齐性修复 | ✅ |
| M-23 | `api-types` 手写类型与契约漂移 | 以最全的一端为准平移缺失字段（纯类型追加） | 否 | ✅ |
| M-25 | grid-reveal 无图状态 rAF 循环不自停 | 四端无图稳态降至 12fps 重绘；有图路径恢复逐帧 | 是：静止态帧率略降 | ✅ |
| M-26 | CI 浅克隆致 website `lastModified` 全量失真 | `ci.yml` 的 checkout 加 `fetch-depth: 0` | 否 | ✅ |
| M-27 | 三个 workflow 无显式 `permissions` | 顶层补 `contents: read`；`check-locales` 与 `clean-logs` 补超时，前者补并发取消 | 否 | ✅ |
| M-28 | Nuxt 端 `check-locales` 无 CI 入口 | `ci.yml` 矩阵为 Nuxt 加一行；同步校准 AGENTS §16 表述 | 否 | ✅ |

### 3.4 低

| 编号 | 问题 | 处理方式 | 行为变化 | 状态 |
| --- | --- | --- | --- | --- |
| L-1 | `clean-logs` 脚本单条 `DELETE` 不分批 | 改为 `LIMIT 1000` 循环，对齐 Nest | 否 | ✅ |
| L-2 | `seed.ts` 无整体事务 | `seed()` 主体套事务 | 否 | ✅ |
| L-3 | Nest 无优雅关闭（helmet 另见 §4） | `enableShutdownHooks()` + 关闭时 `pool.end()` | 否 | ✅ |
| L-4 | 同一 refresh token 可被并发兑换两次；无重放检测 | 三端事务内 `DELETE … RETURNING` 条件删除旧令牌，删除 0 行即 401；家族撤销仍待 Schema 决策 | 是：并发双发仅一路 200，其余 401 | ✅ |
| L-5 | refresh 入口 catch-all 把 DB 故障归一为 401 | 仅验签失败 / 托管记录不存在 / `ver` 不一致抛 401，其余重抛 | 是：DB 故障返回 500 并落日志 | ✅ |
| L-6 | 头像上传链路加固点 | c 先校验 `file.size` 再读内容；d 按扩展名做魔数嗅探（a、b 待确认） | d 是：伪装成图片的文件被拒 | ✅（c/d） |
| L-7 | 登录 `username` 处理口径漂移 | Nest `LoginDto.username` 补 `@Transform` trim | 是：`" admin"` 可登录 | ✅ |
| L-8 | Next proxy matcher 的排除前缀无词边界 | 静态资源排除项收紧 | 否：当前路由表下守卫行为不变 | ✅ |
| L-9 | 注释与实现不一致（6 处） | 逐条改为与现状一致 | 否 | ✅ |
| L-10 | 字典类型删除的引用校验与删除间存在 TOCTOU | count 校验移入事务并在事务内删除，三端同改 | 否 | ✅ |
| L-11 | 组织拖拽排序在事务内逐条 `UPDATE` | 改为单条批量语句，三端同改 | 否 | ✅ |
| L-12 | 日志批量删除 `ids` 无数量上限 | 三端 service 统一限制 200；超限 400 VALIDATION_ERROR，契约 v1.14.3 | 是：超限请求不再生成巨型 IN | ✅ |
| L-13 | `read-stats` 绕路归一单字段；`SORTABLE` 每次重建 | 改用 `normalizeEmploymentStatus`；`SORTABLE` 提为模块级常量 | 否 | ✅ |
| L-14 | Nest 服务端 18 处显式 `any` | `detail` 直传；`handleUniqueError(err: unknown)` 收窄；排序列用列映射 | 否 | ✅ |
| L-15 | 列表 `count` 与数据页非同一事务 | 补注释说明取舍 | 否 | ✅ |
| L-16 | 用户列表 / 详情 `SELECT *` 取出 `password_hash` | 改显式列清单，三端同改 | 否：响应字节级不变 | ✅ |
| L-17 | Nest 的 `tokenVersion` 递增为读旧值回写 | 改为 SQL 原子自增 | 否 | ✅ |
| L-18 | 删除角色 / 菜单与 `to` 唯一校验为先查后做 | 事务内对目标行 `FOR UPDATE`；冲突映射业务码 | 是：并发路径由 500 变为业务错误码 | ✅ |
| L-19 | 角色 `description` 显式 `null` 的清空语义 Nest 与契约偏离 | Nest 改为 `=== undefined` 判别 | 是：`description: null` 可清空 | ✅ |
| L-20 | Nest 框架级 400 的错误码兜底为 `INTERNAL_ERROR` | 过滤器兜底改 `VALIDATION_ERROR` | 是：400 不再携带 500 码 | ✅ |
| L-21 | `EXPORT` 权限点 label 漂移且四端 i18n 缺键 | 四端补 `features.permissions.items.EXPORT`（API 响应不变） | 是：四端显示一致 | ✅ |
| L-22 | api-client 业务请求无超时与取消机制 | 四端合并 30s timeout 与调用方 signal；列表 query 透传 TanStack取消信号 | 是：挂起请求有界，翻页/卸载可取消 | ✅ |
| L-23 | `collapsed-menu` 折叠态 Popover 用裸 `useState`（违反 §7.2） | 改用 `useOverlayState()` | 否 | ✅ |
| L-24 | React 端主题 store 的 `localStorage` 读写无异常防护 | 读写包 try-catch 返回默认值，对齐 Next | 否：存储被禁时不再白屏 | ✅ |
| L-25 | 头像 objectURL 缺卸载兜底释放 | 补 `useEffect` 清理 | 否 | ✅ |
| L-26 | 公告表单提交失败弹两个相同错误 toast | 删除 mutation 的 `onError`，保留 `toast.promise` | 是：失败提示由两个变一个 | ✅ |
| L-27 | `super_admin` / 内置 admin 写保护规则多处手写 | 抽 `lib/user-protection.ts`，统一用常量 | 否 | ✅ |
| L-28 | 位掩码列排序依赖字符串隐式转数字；重复订阅同一 store 切片 | 排序改 `BigInt`；合并订阅 | 否 | ✅ |
| L-29 | Next 端「查看我的公告」无 pending 态；密码校验测试两端不同步 | Next 补 pending 态；测试以 React 版为准同步 | 是：按钮导航期间禁用 | ✅ |
| L-30 | 死代码（4 处） | 删除 | 否 | ✅ |
| L-31 | `use-grant-tree` 的 `selectedItems` 用深层 `ref` 持有循环引用树 | 改 `shallowRef` | 否 | ✅ |
| L-32 | `KeepAliveOutlet` 两个路径级映射无上限增长 | 标签路径变化时清理无对应标签的映射；Nuxt sessionStorage 表加 200 条上限 | 否 | ✅ |
| L-33 | Next 端 code-block 页安装命令写成 `better-admin-react` | 改为 `better-admin-next` | 是：展示文案 | ✅ |
| L-34 | Vue / Nuxt 端 theme-switch 页缺卸载兜底摘除属性 | 补 `onBeforeUnmount` 摘除 `data-theme-demo-vt` | 是：对齐 React | ✅ |
| L-35 | Vue / Nuxt 端 okr-tree 页 fit 双 rAF 无失活取消 | 抽双 rAF 调度 helper，第二帧前失活则跳过 | 否：消除边缘观感缺陷 | ✅ |
| L-36 | github-activity 保留不可达的外部拉取代码 | 维持 vendor 同步，在端点 / hook / 调用链补不可达说明 | 否 | ✅ |
| L-37 | 复制按钮失败静默吞错 | 复制结果三态化，失败显示叉号 / 危险色 / i18n 提示 | 是：失败可感知 | ✅ |
| L-39 | `mulberry32` 每端两份；Vue / Nuxt 端 github-activity 工具函数重复 | `mulberry32` 收敛为四端共享实现；Vue / Nuxt 网格工具与默认 formatter 收进 utils | 否 | ✅ |
| L-42 | `sync-pulled-schema.mjs` 精确字符串修补无命中断言 | 6 条必需修补加命中断言，未命中 exit 1；补成功 / 失败回归测试 | 否 | ✅ |
| L-43 | 环境变量与代码双向脱节 | `.env.example` 补 `LOG_RETENTION_DAYS`（Nuxt）与 `NEXT_MEM_CAP_MB`（website）；`SUPABASE_AVATAR_BUCKET` 待确认 | 否 | ✅（部分） |
| L-44 | React 端 `index.html` 无效 `key` 属性 + viewport 禁用缩放 | 删两个 `key`；viewport 改为允许缩放 | 是：移动端恢复双指缩放 | ✅ |
| L-45 | React / Next 的 `.npmrc: package-lock=true` 孤立配置 | 确认 CI / Vercel 均使用 pnpm-lock 后删除两端 `.npmrc` | 否：不再生成 npm lockfile | ✅ |
| L-46 | website 缺 `turbopack.root` 固定 | 补 `turbopack.root`，注释从 Next 平移 | 否 | ✅ |
| L-47 | `release.yml` 将 `GITHUB_REF_NAME` 插值进 shell 命令 | tag 加 `vX.Y.Z` 白名单；Git 命令改参数数组并加 `--end-of-options` | 否：合法 tag 行为不变 | ✅ |
| L-48 | 1.7MB 字体在五端各复制一份，无一致性机制 | `build-assets.py` 加五端字体 MD5 一致性断言，缺失或不一致即失败 | 否 | ✅ |
| L-49 | `check-locales.yml` 与 `ci.yml` 的 Next 检查重复 | 分支保护未单独引用，删除重复 workflow；保留 ci.yml 矩阵检查 | 否：每 PR 少一次 install | ✅ |
| L-50 | ESLint 关闭规则缺理由注释 + `globalIgnores` 模板残留 | 两端补 `exhaustive-deps` 取舍注释；Next 清理 5 类零命中脚手架 ignore | 否 | ✅ |

### 3.5 建议

| 编号 | 问题 | 处理方式 | 行为变化 | 状态 |
| --- | --- | --- | --- | --- |
| I-2 | 位掩码合法性校验同端内手写多份 | Nest 下沉到 `permissions.enum.ts`，Next / Nuxt 上移到 `permissions.ts`；补 1023 / -1 / 1024 回归 | 否 | ✅ |
| I-3 | 概览统计 15 个并行查询可合并 | 三端改一次 30 日 type+date 日志聚合，派生今日/昨日/7 日/30 日；查询 15→10 | 是：午夜边界不再双计 | ✅ |
| I-4 | Next / Nuxt 用户列表三次回填串行；Nest 多查一列 | 三组回填改 `Promise.all` 并按原序合并；删未消费 `createdAt` 投影 | 否 | ✅ |
| I-5 | 前端纯逻辑测试缺口 | 四端补 `sanitizeNoticeHtml` 行为回归；Next 补 `use-list-query` 并增强 `create-list-store`；Vue / Nuxt 整理 `computed` 导入 | 否 | ✅ |
| I-6 | 同构漂移检测做成 CI 步骤 | 第一阶段新增 AST 归一化脚本与 10 组 React ↔ Next 白名单，接入 CI gate | 否 | ✅（第一阶段） |
| I-8 | Vue 端 `build` 先构建后类型检查 | 对调为 `pnpm type-check && vite build`，类型错误不再产出 dist | 否 | ✅ |
| I-9 | 数据库连接 TLS 不校验服务端证书 | 三端增加 `DATABASE_SSL_REJECT_UNAUTHORIZED` / `DATABASE_SSL_CA_CERT`；运行时、Nest 迁移与 Next / Nuxt 清理脚本共用解析，CA 配置后强制校验 | 是：生产可显式启用服务端身份校验，默认保持兼容 | ✅ |

## 4. 待确认清单（归档快照）

> 本节保留 2026-12-05 归档时的决策快照，不再更新；当前待办与销项状态以 [`code-review-backlog.md`](../code-review-backlog.md) 为准。

每条写明确认点，待逐项拍板后另行处理。

| 编号 | 问题 | 需要确认的点 |
| --- | --- | --- |
| M-6（②③） | proxy 加短 TTL 缓存、`refresh()` 换轻量查询 | 是否接受菜单变更可见性 ≤60s 延迟 |
| M-12 | 已读 / 未读名单每次请求全量装载后内存分页 | 是否现在做 SQL 下推改造（审计建议组织规模扩大前改造即可） |
| M-13 | 发布范围解析逐部门递归 CTE | 是否现在重写（风险较高，需充分的等价性验证） |
| M-24 | loaders 演示墙主线程逐帧 SVG 插值 | 是否接受偏离 vendor 上游（文件头明示与上游保持一致）；改动后需人工走查动画观感 |
| L-3（helmet） | Nest 未挂 helmet | 是否引入 `helmet` 依赖（§18 第 10 条评审） |
| L-6a | 换头像跨扩展名时旧 Storage 对象不清理 | 需连接 Supabase Storage 才能验证，本次全程不碰线上；是否留待线上环境验证后再做 |
| L-6b | 头像超限的三端状态码与错误码不一致 | 契约是否允许 `AVATAR_FILE_TOO_LARGE` 出现在 413 上 |
| L-38 | fluid-orb 无 `webglcontextlost` 处理 | 需要图形面板手工验证，本次不做无法验证的改动 |
| L-40 | Vue / Nuxt 端 playground 格式体系分叉 | 是否给 Nuxt 端补 prettier 配置（仓库级决策） |
| L-41 | React 与 Next 三处依赖版本漂移、锁版方式不一致 | 是否对齐（会改 lockfile，按 §15 约定宜随依赖批次处理） |
| L-43（部分） | Nuxt 的 `SUPABASE_AVATAR_BUCKET` 无代码读取 | 让代码真读该变量，还是从 example 与 runbook 删行 |
| I-1 | 超长文件与函数拆分 | 是否立项（纯移动的重构，范围大） |
| I-7 | CI 矩阵逐 job 独立 install | 是否改为每端一个 job（并行度与额度取舍） |
| E-2（加固） | 测试应用可能落到 Fetch 禁止端口 | 是否让 `createTestApp` 遇禁止端口时换端口重试（仅影响动态端口范围非默认的机器） |
| E-3 | Nest e2e 首个文件的 worker 偶发启动即退出 | 根因未明（本机 Windows + Node 24.15.0 + vitest 4.1.12；CI 的 Linux 上未见）；是否投入排查 |

## 5. 文档同步记录

- **2026-12-04（首批）**：阶段可处理项收尾，已同步 `docs/progress.md` 置顶条目、`AGENTS.md` §19、`docs/mechanisms.md` §44–§45、`docs/feature-matrix.md`（新增前端纯逻辑回归测试行，分母 29 → 30）与 `docs/code-review-backlog.md`（剩余 21 项统一指向本文件 §4）。未推送、未改根版本、未打 tag。
- **2026-12-04（剩余项批次）**：修复 L-4、M-5、M-10、L-22、L-12、M-20、L-45、L-49、I-3、M-25，并完成 H-7 / I-6 第一阶段；同步 `progress.md` 新条目、`mechanisms.md` §46–§50、`feature-matrix.md` 测试说明、`code-review-backlog.md` 与 `AGENTS.md` §19。汇总更新为 87 项已修复、9 项整条待确认；部分子项与补充发现仍在 §4。未推送、未改根版本、未打 tag。
- **2026-12-04（优先项收尾）**：完成 I-9 数据库 TLS 可配置证书校验与 M-1 剩余 11 处入参对齐，OpenAPI 升至 v1.14.4；同步 `progress.md`、`mechanisms.md` §51–§52、`feature-matrix.md`、`code-review-backlog.md` 与 `AGENTS.md` §19。汇总为 88 项已修复、8 项整条待确认；其余按条件触发 / 暂缓。未推送、未改根版本、未打 tag。
- **2026-12-05（归档）**：代码修复阶段收尾，本文与审计报告转为只读追溯；剩余 8 项整条待确认、部分子项与 E-2 / E-3 补充发现迁移至 `code-review-backlog.md`，同步 `AGENTS.md` §13 / §19 与 `progress.md`。未改根版本、未打 tag。
