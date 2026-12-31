# Better Admin — Phase 2 API Contract 设计（OpenAPI 方案）

> 本文档是 Phase 2（NestJS + PostgreSQL）的 **API Contract 设计方案**。
> 本阶段**只做方案对齐，不编写 yaml 文件与业务代码**；落地实现在后续步骤。
>
> 定位：本文档定义「Contract 怎么组织、有哪些端点、统一结构、错误码、权限约定」。
> 真源文件：`nest/openapi/openapi.yaml`（后续按本方案生成）。
> 关联：
> - `nest/docs/database-design.md`（Single Source of Schema）
> - `docs/requirements.md` §8（API 返回结构）、§10（模块）
> - `AGENTS.md` 第 6 节（OpenAPI 为 Contract 唯一事实来源）

---

> **文档状态：已落地并随实现持续更新（非立项提案）**。本文件是 API Contract 的**设计说明**，契约真源是 `openapi/openapi.yaml`；
> 文中若残留 Phase 2 立项期的提案口吻（如「仅方案，未开发」「建议 yaml 结构 `version: 1.0.0`」），均为历史记录，按 AGENTS §13 不回改，
> 实际状态以 openapi.yaml 与代码为准。（2026-09-22 标注，见 `docs/archive/launch-audit.md` #55）


## 0. Contract 真源策略（来自 AGENTS.md 第 6 节）

- **OpenAPI 是 API Contract 唯一事实来源（Single Source of Truth）**。
- 采用 **文档优先（Contract-First）**：先定义 `nest/openapi/openapi.yaml`，NestJS 代码按它实现。
- `@nestjs/swagger` 仅用于：开发期从代码生成 OpenAPI 文档（JSON 出口 `/docs-json`，UI 由 Scalar API Reference 在 `/docs` 承载）供联调，**并定期与 `openapi.yaml` 核对一致性**；yaml 为权威，代码偏差以 yaml 为准修正。
- React / Vue 前端请求、Next.js / Nuxt 自有 Server API 均需遵循同一 Contract。

---

## 1. 全局约定

### 1.1 路由前缀与版本

- 所有接口前缀：`/api`（与 requirements §8 示例一致）。
- 初版不加版本号（`/api/...`）；若后续破坏性变更再引入 `/api/v1`。

### 1.2 统一成功响应

> **风格定调（已与用户确认，维持 requirements.md §8.1 流派 A，不改动）：**
> 成功响应**只包裹 `{data}` / `{data, pagination}`**，**不**返回业务 `code`、`msg` 等冗余信封字段。
> 业务状态由 **HTTP 状态码**表达（200=成功，401/403/404/409 等见 §1.5 / §4）；错误结构见 §1.3。
> 成功提示文案（如「删除成功」）由**前端按操作类型自行给出**，后端不在成功响应中回传 `msg`；
> 个别写操作确需后端确认文案时，在 `data` 内局部带 `message` 字段，**不污染全局信封**。
> 禁止采用「HTTP 永远 200 + 业务 code 包裹」的流派 B——其与 requirements 既定契约冲突，且破坏跨技术栈一致性。

**单对象：**
```json
{ "data": { } }
```

**列表（带分页）：**
```json
{
  "data": [ ],
  "pagination": { "page": 1, "pageSize": 20, "total": 100 }
}
```

**分页参数（query）：** `page`(默认 1)、`pageSize`(默认 10，可选 10/20/30/40/50)、`search`、`sort`、`order`。

### 1.3 统一错误响应

```json
{ "code": "USER_NOT_FOUND", "message": "用户不存在" }
```

- `code`：大写蛇形枚举（见 §4 错误码清单）。
- `message`：中文可读信息（可经前端 i18n 映射，但后端直接给中文，前端不强行翻译）。

### 1.4 字段命名

- 请求/响应字段 **camelCase**（与 DB snake_case 解耦，见 database-design.md 约定）。
- 时间字段统一 ISO8601 字符串（如 `2026-08-21T10:00:00.000Z`）。

### 1.5 认证

- `POST /api/auth/login`、`POST /api/auth/refresh` 无需鉴权。
- 其余接口需在 `Authorization: Bearer <accessToken>` 头携带 JWT。
- 无/无效 token → `401 UNAUTHORIZED`。
- 权限不足 → `403 FORBIDDEN`。

---

## 2. 权限与 Contract 的绑定约定

RBAC 采用位掩码（见 database-design.md §1）。API Contract 层面约定：

- 每个**写操作 / 敏感读操作**在 OpenAPI 的 `operationId` 或 `x-permission` 扩展字段标注所需权限位，例如：
  ```yaml
  x-permission: ADD        # 对应 PERMISSIONS.ADD
  ```
- 后端 `@Permissions('ADD')` 装饰器读取该约定，做位掩码 `&` 校验。
- Contract 中列出每个端点所需权限，前端据此预判按钮可用性（与 `menus.permissions` 同源）。
- `PERMISSIONS` 枚举（真源 `src/db/schema/permissions.enum.ts`，与 database-design.md §1.2 一致）含：`SEARCH`(1) / `ADD`(2) / `EDIT`(4) / `DELETE`(8) / `BATCH_DELETE`(16) / `ADD_CHILD`(32) / `RESET`(64) / `RESET_PASSWORD`(128) / `GRANT`(256) / `EXPORT`(512)，共 **10 个权限点**（v0.3 移除 `SETTINGS_UPDATE`、新增 `RESET_PASSWORD`；`RESET` 为前端「重置」按钮显隐位，`RESET_PASSWORD` 守卫重置密码端点；v0.5 新增 `GRANT` 守卫 `PUT /roles/:id/menus`，原为 EDIT；契约 v1.7.1 新增 `EXPORT`，为通讯录 Excel 导出的**前端按钮门控位、无独立端点**，故不出现在 §3 端点清单的 `x-permission` 列，仅人员通讯录菜单声明该位）。

---

## 3. 端点清单（按模块）

> 以下为每个模块的端点、方法、权限位（`x-permission`）。响应结构遵循 §1.2/§1.3。
>
> **规模实测（2026-09-22，逐 path 统计 `openapi/openapi.yaml` v1.14.0）：48 条路径 / 77 个 path+method 操作**；
> 本节 §3.1–§3.16 合计 77 行端点，与之一一对应（§3.7 Settings 已随契约 v1.3 移除，0 端点）。
> 本节覆盖日志模块与我的账户 / 组织中心 / 公告 / 站内信 / Stats / 系统探针（对应契约 v1.5.0 → v1.14.0）。

### 3.1 认证 `auth`
| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/auth/login` | 无 | 登录，返回 access/refresh token + 用户信息 |
| POST | `/api/auth/logout` | 无* | 登出（强制鉴权，服务端记录登出日志） |
| POST | `/api/auth/refresh` | 无 | 用 refreshToken 换新 accessToken |
| POST | `/api/auth/demo-login` | 无 | 演示快捷登录（契约 v1.10.0，`kind: admin\|random` 两级随机；`DEMO_MODE` 关闭时 404，响应复用 `LoginResponse`） |
| GET | `/api/auth/me` | 需登录 | 当前用户信息 + 角色 + 权限位聚合 |

> *登出接口**强制鉴权**（须携带 Token）：服务端据此在 `logs` 表记录 `type=login, action=logout` 的登出日志，返回 **204 No Content**（无响应体）；前端同时清除本地 Token。这与「记录操作者身份」的审计需求一致，且符合 REST 注销类操作惯例（无业务数据回传）。

### 3.2 权限字典 `permissions`
| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/permissions` | 需登录 | 返回 `PERMISSIONS` 全量枚举（value/label/bits/icon） |

### 3.3 用户 `users`
| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/users` | SEARCH | 列表（分页 + search + status 过滤） |
| GET | `/api/users/:id` | SEARCH | 详情 |
| POST | `/api/users` | ADD | 创建 |
| PUT | `/api/users/:id` | EDIT | 编辑 |
| DELETE | `/api/users/:id` | DELETE | 删除（软删） |
| DELETE | `/api/users?ids=id1,id2` | BATCH_DELETE | 批量删除（逗号分隔 ID；若 URL 超长降级为 `POST /api/users/batch-delete` 传 ids 数组，初版统一用 DELETE+Query） |
| POST | `/api/users/:id/reset-password` | RESET_PASSWORD | 重置密码（初版由 `RESET` 位覆盖，契约 v1.3 起独立为 `RESET_PASSWORD`(128)；v1.8.0 起新密码须 8-20 位且不含用户名，否则 400 `PASSWORD_CONTAINS_USERNAME` / `PASSWORD_SAME_AS_OLD`） |
| PUT | `/api/users/:id/status` | EDIT | 启用/停用 |

### 3.4 角色 `roles`
| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/roles` | SEARCH | 列表（分页 + search） |
| GET | `/api/roles/:id` | SEARCH | 详情 |
| POST | `/api/roles` | ADD | 创建 |
| PUT | `/api/roles/:id` | EDIT | 编辑 |
| DELETE | `/api/roles/:id` | DELETE | 删除 |
| GET | `/api/roles/:id/users` | SEARCH | 角色关联用户名单分页（契约 v1.13.0，在职且未删除，响应 `DirectoryEntry[]`，过滤口径同 `/org/posts/:id/members`） |
| GET | `/api/roles/:id/menus` | SEARCH | 该角色菜单授权（含每菜单 permissions 位） |
| PUT | `/api/roles/:id/menus` | GRANT | 更新角色菜单授权（role_menus.permissions 位；初版 EDIT，契约 v1.4.4 起收敛为 `GRANT`(256)） |

### 3.5 菜单 `menus`
| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/menus` | NONE（仅登录） | 菜单树（可见性按当前用户角色关联过滤，登录态下附 userPermissions 实际位） |
| GET | `/api/menus/tree` | SEARCH | 管理用全量菜单树（不做角色可见性过滤，含停用 / 隐藏节点；契约 v1.3 新增，支持 search 模糊与 order 排序方向） |
| GET | `/api/menus/:id` | SEARCH | 详情 |
| POST | `/api/menus` | ADD | 创建（支持 parentId 子树） |
| PUT | `/api/menus/:id` | EDIT | 编辑 |
| DELETE | `/api/menus/:id` | DELETE | 删除 |
| POST | `/api/menus/:id/add-child` | ADD_CHILD | 新增子级 |

### 3.6 字典 `dict`
| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/dict/types` | SEARCH | 字典类型列表 |
| GET | `/api/dict/types/:code` | SEARCH | 字典类型详情 |
| GET | `/api/dict/types/:code/items` | SEARCH | 某字典项列表（支持 ?lang 仅前端用，后端返回 label + i18nKey） |
| POST | `/api/dict/types` | ADD | 创建字典类型 |
| PUT | `/api/dict/types/:code` | EDIT | 编辑 |
| DELETE | `/api/dict/types/:code` | DELETE | 删除 |
| POST | `/api/dict/types/:code/items` | ADD | 新增字典项 |
| PUT | `/api/dict/items/:id` | EDIT | 编辑字典项 |
| DELETE | `/api/dict/items/:id` | DELETE | 删除字典项 |

### 3.7 系统设置 `settings` — 已移除（v0.3）
> `/api/settings` 系列端点与 `SETTINGS_UPDATE` 权限位已随契约 v1.3 整体移除
> （详见 database-design.md §2.8 / 变更记录）。

### 3.8 日志 `logs`
| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/logs` | SEARCH | 列表（分页 + ?type 过滤 operation/login/api/error；契约 v1.4.8 起附操作人摘要 username / displayName / email / avatar） |
| GET | `/api/logs/:id` | SEARCH | 详情 |
| DELETE | `/api/logs/:id` | DELETE | 删除单条 |
| DELETE | `/api/logs?ids=id1,id2` | BATCH_DELETE | 批量删除（契约 v1.4.8，与 `/api/users?ids=` 同口径；任一 ID 无效整体 400 `INVALID_OPERATION`，日志无软删） |

> 日志为只读为主；写操作由系统在业务动作时自动插入，不提供手动创建端点。

### 3.9 我的账户 `account`（契约 v1.5.0）
| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/account/profile` | 需登录 | 当前用户账户详情（v1.5.2 起含个人链接三字段 website / githubUsername / xUsername） |
| PUT | `/api/account/profile` | 需登录 | 改基本信息（displayName / phone / tags；phone 自契约 v1.8.1 收紧为 11 位大陆手机号） |
| PUT | `/api/account/email` | 需登录 | 改邮箱，须 currentPassword 确认；冲突 409 `EMAIL_EXISTS`、密码不符 400 `CURRENT_PASSWORD_INCORRECT` |
| PUT | `/api/account/password` | 需登录 | 改密码，须 currentPassword；成功后 tokenVersion+1 全端强制下线（v1.8.0 起与旧密码相同返回 400 `PASSWORD_SAME_AS_OLD`） |
| POST | `/api/account/avatar` | 需登录 | 头像上传（multipart，服务端中转写入 Supabase Storage bucket `avatars`；≤2MB，webp/png/jpeg） |
| DELETE | `/api/account/avatar` | 需登录 | 删除头像（契约 v1.5.1；置空 users.avatar 并尽力删 Storage 对象） |

> 本模块为自助接口：仅 `AuthGuard`、**不走 `PermissionsGuard`**（yaml 中 `x-permission: NONE`），故无按钮位。

### 3.10 组织管理 `depts`（契约 v1.6.0）
| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/org/depts/tree` | SEARCH | 组织树全量（未删除；停用由前端置灰；上级选择 / 公告范围 / 通讯录筛选复用） |
| GET | `/api/org/depts` | SEARCH | 组织列表分页（传 parentId 只返回直接下级） |
| POST | `/api/org/depts` | ADD | 新增组织 |
| PATCH | `/api/org/depts/sort` | EDIT | 拖拽排序（同级调序 / 跨级移动，items ≤200；整批校验，任一 ID 无效即全回滚） |
| GET | `/api/org/depts/:id` | SEARCH | 组织详情 |
| PUT | `/api/org/depts/:id` | EDIT | 编辑组织 |
| DELETE | `/api/org/depts/:id` | DELETE | 删除（软删；三级校验按序阻断 `DEPT_HAS_CHILDREN` / `DEPT_HAS_POSTS` / `DEPT_HAS_ACTIVE_USERS`） |

### 3.11 岗位管理 `posts`（契约 v1.6.0）
| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/org/posts` | SEARCH | 岗位列表分页 |
| POST | `/api/org/posts` | ADD | 新增岗位 |
| GET | `/api/org/posts/:id` | SEARCH | 岗位详情 |
| PUT | `/api/org/posts/:id` | EDIT | 编辑岗位 |
| DELETE | `/api/org/posts/:id` | DELETE | 删除（软删，同步清理 user_posts；在职人数 > 0 时 409 `POST_HAS_ACTIVE_USERS`） |
| GET | `/api/org/posts/:id/members` | SEARCH | 岗位在职人员名单（在职人数穿透，过滤 employed 且未删除） |

### 3.12 人员通讯录 `directory`（契约 v1.6.0）
| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/org/directory` | SEARCH | 全员视图分页（组织筛选递归含下级；employmentStatus 缺省 employed；Excel 导出由 `EXPORT`(512) 位前端门控，**无独立端点**） |

### 3.13 公告 `notices`（契约 v1.7.0）
| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/notices` | SEARCH | 管理列表分页（含草稿 / 撤回，实时已读人数与已读率） |
| POST | `/api/notices` | ADD | 发布公告（范围 dept/post/user 取并集、只存记录不展开；publishTime 未来 → draft 定时发布） |
| GET | `/api/notices/mine` | 需登录 | 我的公告（全员消费端：可见范围内已发布，置顶在前 → 排序列 → createdAt 降序） |
| GET | `/api/notices/:id` | 需登录 | 详情（进详情自动记首次已读，唯一约束幂等；范围外且无 SEARCH 位 403 `NOTICE_NOT_VISIBLE`） |
| PUT | `/api/notices/:id` | EDIT | 编辑（须发布人本人或 super_admin，否则 403 `NOTICE_NOT_PUBLISHER`；withdrawn 409 `NOTICE_NOT_PUBLISHED`） |
| DELETE | `/api/notices/:id` | DELETE | 删除（软删，同上发布人保护） |
| POST | `/api/notices/:id/withdraw` | EDIT | 撤回（仅已发布，否则 409 `NOTICE_NOT_PUBLISHED`） |
| GET | `/api/notices/:id/read-stats` | SEARCH | 已读 / 未读人员名单分页（?status=read\|unread） |
| POST | `/api/notices/:id/remind` | EDIT | 一键催办（写站内信；24h 防频 409 `NOTICE_REMIND_TOO_FREQUENT`、无未读 409 `NOTICE_NO_UNREAD`） |

### 3.14 站内信 `notifications`（契约 v1.7.0）
| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/notifications` | 需登录 | 当前用户通知列表分页（铃铛面板） |
| GET | `/api/notifications/unread-count` | 需登录 | 未读数（红点轮询） |
| POST | `/api/notifications/read-all` | 需登录 | 全部已读 |
| POST | `/api/notifications/:id/read` | 需登录 | 单条已读 |

> §3.13 的 `/notices/mine`、`/notices/:id` 与本章 4 个端点在 yaml 中**不写 `x-permission`**（消费接口，仅 `AuthGuard`）；DEMO_MODE 下 read-all 与单条 read 在只读守卫白名单内（契约 v1.10.0）。

### 3.15 Dashboard 概览 `stats`（契约 v1.11.0）
| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/stats/overview` | NONE（仅登录） | 只读聚合，任意已登录用户（不走 PermissionsGuard）：KPI 计数 + 近 7 日迷你序列 + 登录趋势 + 角色占比 + 最新公告 ≤5 + 最近操作日志 ≤10；**v1.12.0 起无查询参数**，7/30 区间由前端本地截取 |

### 3.16 系统探针 `system`（契约 v1.14.0）
| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| GET | `/api/health` | NONE（`security: []`，免鉴权） | 存活探针：无数据库访问、不写 api 日志，供 Render 免费层保活定时器每 5-10 分钟 ping；NestJS 部署专用，Next / Nuxt 不做对等实现（背景见仓库根 `docs/archive/launch-audit.md` #2） |

---

## 4. 错误码清单（全局）

> 初版错误码（大写蛇形）。后续按模块补充，统一登记在此，禁止散落。

| code | HTTP | 含义 |
| --- | --- | --- |
| UNAUTHORIZED | 401 | 未登录或 token 无效 |
| TOKEN_EXPIRED | 401 | accessToken 过期 |
| FORBIDDEN | 403 | 无权限（位掩码校验失败） |
| VALIDATION_ERROR | 400 | 请求参数校验失败（zod） |
| USER_NOT_FOUND | 404 | 用户不存在 |
| ROLE_NOT_FOUND | 404 | 角色不存在 |
| MENU_NOT_FOUND | 404 | 菜单不存在 |
| DICT_TYPE_NOT_FOUND | 404 | 字典类型不存在 |
| SETTING_NOT_FOUND | 404 | ~~设置项不存在~~ —— 已废止（契约 v1.3 随 Settings 模块移除，实现不再返回该码；保留此行仅为追溯，见 §3.7） |
| LOG_NOT_FOUND | 404 | 日志不存在 |
| USERNAME_EXISTS | 409 | 用户名已存在 |
| EMAIL_EXISTS | 409 | 邮箱已存在 |
| INVALID_CREDENTIALS | 401 | 用户名或密码错误（含软删除用户命中失败） |
| USER_DISABLED | 401 | 登录鉴权加固（v1.4.7）：停用用户拒绝新登录 |
| REFRESH_TOKEN_INVALID | 401 | refreshToken 无效 |
| INVALID_OPERATION | 400 | 批量删除时部分 ID 无效、或跨租户/越权操作等业务拒绝 |
| SELF_OPERATION_FORBIDDEN | 400 | 用户写操作保护（v1.4.6）：不能操作当前登录用户本人 |
| ADMIN_USER_PROTECTED | 403 | 用户写操作保护（v1.4.6）：内置 admin 用户不可删除/停用/重置密码 |
| SUPER_ADMIN_USER_PROTECTED | 403 | 用户写操作保护（v1.4.6）：super_admin 绑定用户不可删除/停用/重置密码（操作者同为超管豁免） |
| SUPER_ADMIN_ROLE_BINDING_PROTECTED | 403 | super_admin 角色绑定保护（v1.4.6）：非超管操作者不可为用户绑定/移除 super_admin 角色 |
| SUPER_ADMIN_LAST_PROTECTED | 403 | super_admin 绑定不变量（v1.9.0）：`PUT /users/{id}` 将移除最后一个启用中且未删除的超管绑定时拒绝（归零后无自助恢复手段） |
| CURRENT_PASSWORD_INCORRECT | 400 | 我的账户（v1.5.0）：改邮箱 / 改密码时当前密码确认失败 |
| AVATAR_FILE_INVALID | 400 | 头像上传（v1.5.0）：未提供文件或类型非法（仅 webp / png / jpeg） |
| AVATAR_FILE_TOO_LARGE | 413 | 头像上传（v1.14.5）：文件超过 2MB |
| AVATAR_UPLOAD_FAILED | 500 | 头像上传（v1.5.0）：Supabase Storage 写入失败 |
| PASSWORD_CONTAINS_USERNAME | 400 | 密码策略（v1.8.0）：新密码包含用户名（用户名 ≥3 位时做不区分大小写的包含检查） |
| PASSWORD_SAME_AS_OLD | 400 | 密码策略（v1.8.0）：新密码与当前密码相同（bcrypt 比对；`PUT /account/password` 原「相同则静默成功」行为废止） |
| ROLE_IN_USE | 409 | 角色仍关联用户，无法删除 |
| ROLE_CODE_EXISTS | 409 | 角色 code 已存在（v1.7.1 补录登记，实现已有） |
| ROLE_NAME_EXISTS | 409 | 角色名称已存在（v1.7.1 补录登记，实现已有） |
| SUPER_ADMIN_ROLE_PROTECTED | 403 | 系统内置角色保护（v1.4.3）：super_admin 授权不可修改 / 角色不可删除 / 不可停用 |
| MENU_TO_INVALID | 400 | 菜单路由路径格式非法（须以 / 或 https:// 开头） |
| MENU_TO_EXISTS | 409 | 菜单路由路径已存在（to 非空时全局唯一） |
| MENU_PARENT_INVALID | 400 | 父菜单不合法（不存在 / 移动到自身或自身下级） |
| MENU_HAS_CHILDREN | 409 | 存在子菜单，无法删除 |
| DICT_ITEM_NOT_FOUND | 404 | 字典项不存在 |
| DICT_TYPE_CODE_EXISTS | 409 | 字典类型 code 已存在（v1.7.1 补录登记，实现已有） |
| DICT_TYPE_IN_USE | 409 | 字典类型仍被字典项引用，无法删除（v1.4.1 补录） |
| DICT_ITEM_VALUE_EXISTS | 409 | 同字典类型下 value 已存在 |
| DICT_ITEM_LABEL_EXISTS | 409 | 同字典类型下 label 已存在（v0.9 起 label 亦唯一） |
| DEPT_NOT_FOUND | 404 | 组织不存在（v1.6.0） |
| DEPT_PARENT_INVALID | 400 | 上级组织不合法（不存在 / 已停用 / 移动到自身或自身后代下，v1.6.0） |
| DEPT_NAME_EXISTS | 409 | 组织名称已存在（未删除记录间唯一，v1.6.0） |
| DEPT_CODE_EXISTS | 409 | 组织编码已存在（未删除记录间唯一，v1.6.0） |
| DEPT_HAS_CHILDREN | 409 | 组织删除三级校验第 1 步：存在下级组织（v1.6.0） |
| DEPT_HAS_POSTS | 409 | 组织删除三级校验第 2 步：存在岗位（v1.6.0） |
| DEPT_HAS_ACTIVE_USERS | 409 | 组织删除三级校验第 3 步：存在在职人员（v1.6.0） |
| POST_NOT_FOUND | 404 | 岗位不存在（v1.6.0） |
| POST_NAME_EXISTS | 409 | 同一组织下岗位名称已存在（v1.6.0） |
| POST_HAS_ACTIVE_USERS | 409 | 岗位下存在在职人员，无法删除（v1.6.0） |
| NOTICE_NOT_FOUND | 404 | 公告不存在（v1.7.0） |
| NOTICE_NOT_VISIBLE | 403 | 公告详情可见性校验失败：不在发布范围内且无管理权限（v1.7.0） |
| NOTICE_NOT_PUBLISHER | 403 | 公告编辑 / 删除 / 撤回 / 催办要求发布人本人或 super_admin（v1.7.0） |
| NOTICE_NOT_PUBLISHED | 409 | 已撤回公告不可编辑 / 非已发布状态不可撤回（v1.7.0） |
| NOTICE_REMIND_TOO_FREQUENT | 409 | 催办 24 小时防频（v1.7.0） |
| NOTICE_NO_UNREAD | 409 | 催办无未读人员（v1.7.0） |
| NOT_FOUND | 404 | 资源不存在（通用；契约 v1.10.0：`DEMO_MODE` 关闭时 `POST /auth/demo-login` 亦返回此码） |
| DEMO_USER_NOT_AVAILABLE | 404 | 演示模式（v1.10.0）：demo-login 候选池为空（对应演示角色下无可用用户） |
| DEMO_READONLY | 403 | 演示模式（v1.10.0）：**全局语义**——`DEMO_MODE=true` 时只读守卫先于鉴权拦所有非 GET 请求（白名单：auth 四端点 + notifications 已读）；因各写端点不再逐个声明，故只登记于此 |
| TOO_MANY_REQUESTS | 429 | auth 接口限流（v1.14.1）：`AuthThrottlerGuard` 按 IP 固定窗口计数（login / demo-login 20 次/60s，refresh 放宽 60 次/60s），`components.responses.TooManyRequests` 只登记于此、auth 三口 `$ref` 引用；429 不落 api / error 日志（与 `DEMO_READONLY` 同口径），窗口过后自动恢复 |

---

## 5. 关键数据结构（Contract 层，camelCase）

> 与 database-design.md 表字段映射，此处仅列 Contract 表示。

**User**
```json
{
  "id": "u_1", "username": "admin", "email": "a@b.com",
  "displayName": "管理员", "avatar": null, "status": "active",
  "roles": [ { "id": "r_1", "name": "超级管理员", "code": "super_admin" } ],
  "createdAt": "2026-08-21T10:00:00.000Z",
  "updatedAt": "2026-08-21T10:00:00.000Z"
}
```
> `roles` = 用户关联的角色数组（`user_roles` → `roles` 联查，含 id/name/code）。创建/编辑用户时，请求体携带 `roleIds: string[]`（非必填；编辑时传空数组或不传即清空该用户角色关联）。

**Menu（树节点，含权限位）**
```json
{
  "id": "m_users", "label": "用户管理", "i18nKey": "menu.users",
  "icon": "lucide:users", "to": "/users", "parentId": null,
  "sort": 1, "permissions": 15, "userPermissions": 11,
  "children": [ ]
}
```
> `permissions` = 全量按钮位；`userPermissions` = 当前用户实际授权位（登录态返回）。

**RoleMenu 授权**
```json
{ "menuId": "m_users", "permissions": 11 }
```

**Setting** — 已废止（契约 v1.3）
> 原 `{ "key", "value", "group", "description" }` 结构随 Settings 模块与 `/api/settings` 端点一并移除（见 §3.7），
> 当前契约中**不存在**该 schema；`settings` 表声明的遗留源码口径见 database-design.md §2.8。

**Log**
```json
{
  "id": "l_1", "type": "operation", "userId": "u_1",
  "action": "user.create", "ip": "1.2.3.4", "userAgent": "...",
  "detail": { }, "createdAt": "2026-08-21T10:00:00.000Z"
}
```

**AuthLogin 响应**
```json
{
  "data": {
    "accessToken": "...", "refreshToken": "...",
    "user": { "id": "u_1", "username": "admin", "roles": ["super_admin"], "permissions": 9223372036854775807 }
  }
}
```
> 注：超级管理员使用全 1 掩码（9223372036854775807）代表全量权限，普通管理员/角色为实际位聚合值（详见 database-design.md §1.1）。示例中 permissions 字段仅作示意，实际返回按角色聚合计算。
> `permissions` = 用户全部权限位聚合（整数），前端据此与 `menus.userPermissions` 双重校验。

---

## 6. OpenAPI 文档组织建议

`nest/openapi/openapi.yaml` 建议结构：
```yaml
openapi: 3.0.3
info:
  title: Better Admin API
  version: 1.0.0
servers:
  - url: https://api.better-admin.cc/api
  - url: http://localhost:3000/api   # 本地
tags:                                # 按模块分 tag
  - name: Auth
  - name: Permissions
  - name: Users
  - name: Roles
  - name: Menus
  - name: Dict
  - name: Logs
components:
  securitySchemes:
    bearerAuth: { type: http, scheme: bearer, bearerFormat: JWT }
  schemas:
    Error: { ... }
    Paginated: { ... }
  responses:
    Unauthorized: { ... }
    Forbidden: { ... }
paths:
  /auth/login: { ... }
  # ... 各模块端点
```

- 每个 path item 用 `x-permission` 标注所需位（§2）。
- `security` 全局要求 `bearerAuth`，login/refresh/logout 显式置空。
- API 文档 UI（Scalar API Reference）挂在 `/docs`，OpenAPI JSON 挂在 `/docs-json`（NestJS 启动时均可访问；2026-09-15 起 UI 由 Swagger UI 换为 Scalar，JSON 出口不变）。

---

## 7. 与需求和架构对齐

| requirements / AGENTS | Contract 体现 |
| --- | --- |
| §8.1 统一响应结构 | §1.2 / §1.3 |
| §8 RESTful 设计 | §3 各模块端点 |
| §6 OpenAPI 唯一事实 | §0 文档优先策略 |
| §8(认证) 不用 Supabase Auth | §1.5 JWT Bearer |
| §10 模块全覆盖 | §3 八模块端点 |
| RBAC 服务端强制 | §2 x-permission + §4 FORBIDDEN |
| 四技术栈一致 | 同一 yaml 约束 React/Vue/Next/Nuxt |

---

## 8. 后续步骤（不在此文档执行）

1. 按本方案生成 `nest/openapi/openapi.yaml`（真源文件）。
2. 初始化 NestJS 工程，接入 Drizzle（database-design.md 表）。
3. 实现各模块，代码与 yaml 对齐；Swagger UI `/docs` 核对。
4. 种子 + 迁移；基础测试。
5. 更新 `docs/progress.md` 进度记录，并同步 `AGENTS.md` 当前阶段指针。

---
