# 契约缺口清单（阶段一 A2 前半交付物）

> **状态：已确认并执行（2026-12-13）**——按 §5 方案落地为契约 **v1.14.8**（纯声明补齐，无路径 / 结构 / 运行时行为变化），执行中的勘误与最终口径见 §7；本文保留初版内容供追溯，与 §7 冲突处以后者为准。
> 判定方法：① 全量扫描 `openapi.yaml` 的 `required` / 错误码声明；② 解析 Nest 源码「controller 路由 → service 方法（含调用闭包）→ 抛错码」映射；③ 与契约各操作文本交叉比对。全部结论有源码或 YAML 行级依据。

## 1. 缺 `required` 的 schema（20 个）

### 1.1 响应实体——建议补 required（11 个）

「必返」依据 = Nest 视图构造（总会返回该键）+ 四端手写类型的必填口径；可空列保留 `nullable: true`、仍进 `required`（键恒在、值可 null）。

| schema | 建议 required | 说明 |
| --- | --- | --- |
| `User` | id, username, email, displayName, avatar, phone, tags, status, website, githubUsername, xUsername, deptId, deptName, employeeNo, entryDate, employmentStatus, gender, roles, posts, createdAt, updatedAt, lastLoginAt | tags 键恒在、值可 null（`nullable: true` 已在 v1.14.7 补）；手写 react 口径 tags 必返非 null 与 Nest 实际不符的疑虑经源码复核排除（管理视图透传原始 null，键不缺） |
| `Role` | id, name, code, description, enabled, sort, createdAt, updatedAt | userCount / readers 仅列表接口回填，保持可选（详情不带） |
| `MenuNode` | id, label, icon, sort, keepAlive, hideInMenu, enabled, defaultOpen, permissions | i18nKey / to / parentId / userPermissions / children 保持可选（叶子节点的 children 由实现返回空数组与否**待实测**，实测后再定是否进 required） |
| `PermissionItem` | value, label, bits, icon | bits 是数字类型（全契约唯一） |
| `UserRoleSummary` | id, name, code | |
| `UserPostSummary` | id, name, category, isMain | |
| `DictType` | id, code, name, description, createdAt, updatedAt | description 保持 nullable |
| `DictItem` | id, typeCode, value, label, i18nKey, sort, enabled | i18nKey 保持 nullable |
| `Log` | id, type, userId, username, displayName, email, avatar, action, ip, userAgent, detail, createdAt | 可空列（userId / username / displayName / email / avatar / ip / userAgent / detail）保持 nullable、键恒在 |
| `RoleMenusResponse` | roleId, menus | |
| `Notification` | id, type, title, createdAt（已有）**+ content, link, readAt** | 三个可空列键恒在（手写口径）；现 required 缺这三项 |

### 1.2 已有 required 但键不全的实体（次级补强，7 个）

| schema | 建议 required 增补 |
| --- | --- |
| `AccountProfile`（已有 id/username/email/displayName/status/roles/createdAt/updatedAt） | + avatar, phone, tags, website, githubUsername, xUsername, lastLoginAt |
| `Notice`（已有 id/title/status/isTop/publishTime/readCount/totalCount/createdAt/updatedAt） | + publisherId, publisherName, publisherEmail, publisherAvatar, readRate |
| `DirectoryEntry`（已有 id/username/displayName/employmentStatus） | + avatar, employeeNo, deptId, deptPath, mainPostId, mainPostName, phone, email, entryDate |
| `NoticeReadStatEntry`（已有 userId/displayName/employmentStatus） | + username, avatar, deptPath, mainPostName, readAt |
| `NoticeScope`（已有 scopeType/targetId） | + targetName |
| `RoleReader` / `NoticeReader`（已有 id/name） | + avatar |
| `StatsNoticeItem`（已有 id/title/publishTime）/ `StatsLogItem`（已有 id/action/createdAt） | + publisherName, publisherAvatar / + username, displayName, avatar |

> 初版遗漏、执行时一并补上的同类条目：`AuthUser`（+ avatar, phone, tags, website, githubUsername, xUsername；auth 视图 `tags ?? []` 归一为恒非 null）、`Dept`（+ parentId, code, leaderId, leaderName, childCount, postCount, userCount）、`DeptTreeNode`（+ parentId, code, leaderId, leaderName, leaderAvatar）——均为 `toView` 字面量构造的键恒在字段，见 §7。

### 1.3 更新类请求 schema——`required: []` 是**有意的**（9 个，不补）

`PUT` 语义为「缺省不修改」：LogoutRequest、UserUpdateRequest、AccountProfileUpdateRequest、RoleUpdateRequest、MenuUpdateRequest、DictTypeUpdateRequest、DictItemUpdateRequest、DeptUpdateRequest、PostUpdateRequest、NoticeUpdateRequest（含 NoticeUpdateRequest 共 10 个，其中 LogoutRequest 连带确认）。这些保持现状；报告在覆盖报告里登记即可。

### 1.4 组合 schema（1 个）

`NoticeDetail` 是 `allOf` 组合（自身无 properties），`required` 不适用；其范围明细经引用 `Notice` + 自有 `scopes` 表达，无需处理。

## 2. 错误码未登记

> ⚠️ **初版本节有误，已被 §7 勘误更正**：初版扫描脚本的字符类过滤器把不含下划线的码误判为「契约零提及」，据此写的「7 个」不准确。**实测真实未登记为 5 个**（下表）；`UNAUTHORIZED` 与 `FORBIDDEN` 在 `components.responses.Unauthorized` / `.Forbidden` 的 example 里早已登记，无需处理。

| 错误码 | Nest 抛出点 | 影响 |
| --- | --- | --- |
| `REFRESH_TOKEN_INVALID` | auth.service（refresh 轮换 / 重放） | 401；契约已声明 401 响应但未写明该码 |
| `MENU_NOT_FOUND` | menus.service（get / update / add-child / delete） | 404；`GET /menus/{id}` 等未声明 404 |
| `DICT_TYPE_NOT_FOUND` | dict.service（详情 / 更新 / 删除 / items 路由） | 404 |
| `DICT_ITEM_NOT_FOUND` | dict.service（items 更新 / 删除） | 404 |
| `LOG_NOT_FOUND` | logs.service（详情 / 删除） | 404；契约未声明 404 |

## 3. 按操作缺失的错误响应声明

> ⚠️ **初版本节口径偏宽，已被 §7 勘误更正**：初版把「操作文本未提及码」都计为缺口，但经共享组件（`$ref: NotFound` 的 example、各内联 400 / 403 块的描述）隐式声明的并不缺；另经逐点可达性核验（`create` 末尾对刚插入行调 `findOne` 恒命中、`createMenu` 的 `parentMissing` 仅 add-child 为 `not-found`），下表多数行被证伪。**状态级真实缺口以 §7 的清单为准**（4 处），本文表格保留作初版判定方法的记录。

| 操作 | Nest 抛出 | 该操作未声明 |
| --- | --- | --- |
| GET/PUT /account/*、POST/DELETE /account/avatar | `USER_NOT_FOUND`（用户被删后的会话残留请求） | USER_NOT_FOUND |
| POST /auth/refresh | `REFRESH_TOKEN_INVALID` | 全局 |
| GET/PUT/DELETE /dict/types/{code}、GET items | `DICT_TYPE_NOT_FOUND` | 全局 |
| POST /dict/types、PUT /dict/types/{code}、POST items、PUT items | `DICT_ITEM_LABEL_EXISTS` / `DICT_ITEM_VALUE_EXISTS` | 两码 |
| PUT/DELETE /dict/items/{id} | `DICT_ITEM_NOT_FOUND` / `DICT_TYPE_CODE_EXISTS` | 全局 + 一码 |
| GET/DELETE /logs/{id} | `LOG_NOT_FOUND` | 全局 |
| GET /menus/{id}、POST /menus、add-child、PUT、DELETE | `MENU_NOT_FOUND`（add-child 还缺 `MENU_PARENT_INVALID` / `MENU_TO_INVALID`） | 全局 + 两码 |
| PUT /notices/{id}、POST withdraw | `NOTICE_NOT_VISIBLE` | 一码 |
| POST /org/depts | `DEPT_NOT_FOUND` | 一码 |
| POST /org/posts | `POST_NOT_FOUND` | 一码 |
| GET /roles/{id}、GET/PUT /roles/{id}/menus、DELETE /roles/{id} | `ROLE_NOT_FOUND` | 一码 |
| GET /users/{id}、DELETE /users/{id}、reset-password、status | `USER_NOT_FOUND` | 一码 |
| POST /users | `EMAIL_EXISTS` | 一码 |
| PUT /users/{id} | `EMAIL_EXISTS` / `USERNAME_EXISTS` / `SELF_OPERATION_FORBIDDEN` / `USER_NOT_FOUND` / `VALIDATION_ERROR` | 五码 |

**系统性结论（初版口径，已被 §7 修正）**：401（`Unauthorized`）、403（`Forbidden`）、400 校验（`ValidationError`）、404 详情类（部分已声明）、429 限流的**响应组件本身已存在**（components.responses 六件套），缺口集中在：① 组件未绑定到个别操作（漏 `$ref`）；② 业务码未写进操作的描述 / examples。

## 4. 请求体可空性缺口（A1 新发现，1 处）

| schema.属性 | 契约现状 | Nest 实际 | 证据 |
| --- | --- | --- | --- |
| `DeptCreateRequest.code` / `DeptUpdateRequest.code` | `type: string`（无 nullable） | 接受 null：创建 = 不设置编码；更新 = 清空 | `depts.service.ts:389`（`dto.code ?? null`）、`:434`（`undefined ? existing : dto.code`）；Nest DTO 声明 `code?: string | null`；四端业务代码以 `values.code || null` 提交；`DeptUpdateRequest.code` 的描述文本甚至已写「null 清空」而 schema 未声明 |
| `DeptUpdateRequest.parentId` / `leaderId` | 已有 nullable | — | 无缺口 |

> A1 处置：四端别名层对该字段做了注释锚点的过渡放宽（`string | null`，纯类型层）；v1.14.8 补 nullable 后已删除覆盖。

## 5. 补强方案（已确认并执行，契约升 v1.14.8）

| 步骤 | 内容 | 执行结果 |
| --- | --- | --- |
| ① | 全局登记错误码：共享组件描述枚举 + 各操作补齐状态级缺口 | 已执行，最终范围见 §7（初版的 components.responses example 补录经复核不缺，撤销） |
| ② | §1.1 + §1.2 补 required（含 Notification 键不全项） | 已执行，23 个 schema（含初版遗漏的 AuthUser / Dept / DeptTreeNode） |
| ③ | `DeptCreateRequest.code` / `DeptUpdateRequest.code` 补 `nullable: true`（§4） | 已执行；四端别名层删除过渡覆盖 |
| ④ | `MenuNode.children` 是否进 required 由实测决定 | 源码核验：`buildTree` 对每个节点初始化 `children: []`（叶子恒为空数组，menus.service.ts:141）——键恒在成立；契约保守保持 optional（与手写口径一致），断言层断言键存在 |
| ⑤ | 版本注记追加 v1.14.8 行；`openapi-design.md` 变更记录表追加；AGENTS §19 / requirements / 文档站版本号同步 | 已执行（与 A0 相同的 8 处出处清单） |
| ⑥ | Next / Nuxt 的 X1–X3 差异**不收敛**（保持豁免登记），是否对齐另立决策（计划 §10.2 第 17 项） | 维持豁免 |

**执行顺序**：① → ② → ③ 一次性进契约（v1.14.8）；随后 A2 后半按 CASE-PLAN.md 写断言，在三目标上全绿后本阶段验收。

## 6. 契约测试套件的依赖评审（A2 开工前登记，定稿于断言阶段）

| 依赖 | 版本 | 用途 | nullable 证据 | 状态 |
| --- | --- | --- | --- | --- |
| `vitest` | 4.1.12（与各端同版精确锁） | 测试框架 | — | **已定稿**（`tests/package.json` 精确锁版；与各端同版本线） |
| `ajv` + OpenAPI 3.0→JSON Schema 转换层 | ajv **8.17.1**（TS 生态最成熟） | 响应体按契约 schema 校验 | 3.0.3 的 `nullable: true` 非标准关键字——`helpers/contract-schema.ts` 的转换层把 `nullable` 展开为 `type: [T, "null"]`（enum 追加 null）、剥离 `format` / `example`、实体对象补 `additionalProperties: false`、`allOf` 成员不各自封闭；递归 `$ref`（MenuNode.children）可解 | **已定稿**（真实契约原型验证通过后入库，非候选） |
| `yaml` | **2.7.1** | 解析 `openapi.yaml`（契约真源），供 schema 校验与覆盖收尾共用 | — | **已定稿**（`tests/package.json` 精确锁版；契约是 YAML，无现成替代） |

> 无现成替代的结论不变（仓库无任何 Schema 校验能力）。三项均为开发依赖，装在独立的 `tests/` 项目里，不进任何 `apps/*`（AGENTS §15 锁版本约定）。Dependabot 已覆盖 `/tests` 仅做安全更新（`.github/dependabot.yml`）。

## 7. 勘误与最终执行口径（2026-12-13，与上文冲突处以本节为准）

1. **§2 未登记错误码实为 5 个**（非 7）：`REFRESH_TOKEN_INVALID` / `MENU_NOT_FOUND` / `DICT_TYPE_NOT_FOUND` / `DICT_ITEM_NOT_FOUND` / `LOG_NOT_FOUND`。初版把 `UNAUTHORIZED` / `FORBIDDEN` 误判为未登记——扫描脚本的 `c.includes('_')` 过滤器把不含下划线的码排除在「契约文本集合」外，而两者在共享组件 example 中早有登记（grep 计 16 处）。计划文档 §2.1 记「6 个未登记」同样不准（真值 5）。
2. **§3 按操作缺口的口径修正为「状态级缺失」**：只有响应状态码本身未在该操作声明的才算缺口。用「码 → 异常类 → 状态 → 操作 responses 键」重算后，初版 38 行大多为误报（经共享组件隐式声明、或闭包分析把 `findOne` 后置校验 / 共享 helper 误归因到 create 路径——`POST /menus`、`POST /org/depts`、`POST /org/posts` 的 404 逐一源码核验后均不可达，未加）。**真实状态级缺口仅 4 处，已全部补齐**：
   - `PUT /dict/types/{code}` + 409（`DICT_TYPE_CODE_EXISTS`）
   - `GET /dict/types/{code}/items` + 404（`DICT_TYPE_NOT_FOUND`）
   - `POST /dict/types/{code}/items` + 404（`DICT_TYPE_NOT_FOUND`）
   - `PUT /users/{id}` + 409（`USERNAME_EXISTS` / `EMAIL_EXISTS`）
   另有三处有意加强（非缺口）：`POST /auth/refresh` 的 401 由 `$ref` 内联化并声明 `REFRESH_TOKEN_INVALID`；共享 `NotFound` 组件描述枚举各资源 404 码；共享 `Unauthorized` 组件描述补 USER_NOT_FOUND 会话残留说明。
3. **§1.2 初版漏了三个同类 schema**，执行时一并补上：`AuthUser`、`Dept`、`DeptTreeNode`（键恒在依据：各服务 `toView` 字面量构造；AuthUser.tags 经 `?? []` 归一为恒非 null——因此 AuthUser 的 tags 是 required 且**无** nullable，与管理端 `User.tags` 的 nullable 形成有意的口径差异）。
4. **required 最终清单**：初版 §1.1 的 `User` 建议中 tags 曾标注「不进 required」，执行时修正为进（键恒在、值可 null，`nullable: true`）；`Notice.readers` 保持可选（初版正确）。
5. 方法论沉淀（防复发）：码→状态必须**逐抛出点**判定，不能取全仓首个命中（`USER_NOT_FOUND` 在 account 域是 401、org 域是 400、users 域是 404）；「service 方法闭包抛错」对 create 类路由会经由末尾的 `findOne(row.id)` 与共享 helper 产生不可达归因，逐一可达性核验后才写入契约。

## 8. 套件运行发现的新缺口（2026-12-13 发现，同日全部修复）

> 以下三项由契约测试套件在 CI 实测抓出，**均先登记、经用户授权后修复**（2026-12-13）：§8.1 改 Nest 三处写操作走读路径组装；§8.2 契约升 v1.14.9 补 `Dept.leaderAvatar`；§8.3 三端缺凭据分支统一抛 `AVATAR_UPLOAD_FAILED`。套件的 `expectSchemaIgnoring` 登记已全部撤销，恢复严格 `expectSchema`。

### 8.1 Nest 写操作响应泄漏 `passwordHash`（实现缺陷，建议尽快修）

- **现象**：`POST /users`、`PUT /users/{id}`、`PUT /users/{id}/status` 的响应 data 含 `passwordHash` / `tokenVersion` / `deletedAt` 三个内部键（`.returning()` 整行全量泄漏），契约 `User` schema 均不含（`additionalProperties: false` 校验抓出）。
- **根因**：三处写操作在事务里用 `.returning()` 取整行（`users.service.ts:557` 附近 `tx.insert(...).returning()`、update 的 `const [updated] = await tx.update(...).returning()`、status 同理），随后 `toView(row, ...)` 以 `...row` 展开——`UserRow` 类型虽声明为 `USER_COLUMNS` 的 Pick，但 TS 断言掩盖了运行时整行对象。读路径（`findAll` / `findOne`）用 `.select(USER_COLUMNS)` 显式投影，无泄漏。
- **影响**：BCrypt 哈希（成本 10）下发到客户端，属信息泄漏；三端中 Nest 独有（Next / Nuxt 未观察到）。
- **建议修法**（一行级）：三处改 `toView(pickPublicUserColumns(row))` 或用 `.returning()` 指定列；修复后套件恢复严格 `expectSchema('User', ...)`。
- **验证**：本地无库无法复现，以 CI contract job 为验证环境。

### 8.2 契约 `Dept` schema 缺 `leaderAvatar`（文档缺口）

- **现象**：`GET /org/depts`、`GET /org/depts/{id}`、`POST/PUT/DELETE /org/depts` 的 data 含 `leaderAvatar`（头像 URL 或 null），契约 `Dept` schema 未声明该属性（`DeptTreeNode` 有，`Dept` 没有）。
- **依据**：`depts.service.ts:92` 的 `toView` 字面量对列表与树共用，`leaderAvatar: row.leaderAvatar` 恒返回。
- **建议修法**：契约 `Dept` 补 `leaderAvatar: { type: string, nullable: true }` 并进 required（键恒在），随下次契约变更升 patch 版本。

### 8.3 头像上传失败码与契约不一致（轻微）

- **现象**：CI 无 Supabase 凭据时，Nest `POST /account/avatar` 返回 500 且 `code` 为通用 `INTERNAL_ERROR`，而契约该端点 500 的描述写的是 `AVATAR_UPLOAD_FAILED`。
- **影响**：客户端无法按契约区分「存储写入失败」与其它内部错误；三端（Nest / Next / Nuxt）在无凭据环境下的 code 也不统一。
- **建议修法**：Nest 的 AvatarStorageService 把未配置凭据/写入失败的异常包成带 `code: 'AVATAR_UPLOAD_FAILED'` 的 HttpException（或契约把该 500 的 code 放宽为「实现自定义」）。修复后套件恢复只断言 `AVATAR_UPLOAD_FAILED`。
