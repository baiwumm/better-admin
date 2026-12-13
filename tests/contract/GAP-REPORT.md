# 契约缺口清单（阶段一 A2 前半交付物）

> **状态：待用户确认**（2026-12-13 发出）。确认后按 §5 补强方案执行，契约升 **v1.14.8**。
> 判定方法：① 全量扫描 `openapi.yaml` 的 `required` / 错误码声明；② 解析 Nest 源码「controller 路由 → service 方法（含调用闭包）→ 抛错码」映射；③ 与契约各操作文本交叉比对。全部结论有源码或 YAML 行级依据。

## 1. 缺 `required` 的 schema（20 个）

### 1.1 响应实体——建议补 required（11 个）

「必返」依据 = Nest 视图构造（总会返回该键）+ 四端手写类型的必填口径；可空列保留 `nullable: true`、仍进 `required`（键恒在、值可 null）。

| schema | 建议 required | 说明 |
| --- | --- | --- |
| `User` | id, username, email, displayName, avatar, phone, status, website, githubUsername, xUsername, deptId, deptName, employeeNo, entryDate, employmentStatus, gender, roles, posts, createdAt, updatedAt, lastLoginAt | **tags 不进**（v1.14.7 已补 nullable，可缺省口径待 A1 别名层对齐后复核；手写 react 口径 tags 必返非 null 与 Nest 实际不符） |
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

### 1.3 更新类请求 schema——`required: []` 是**有意的**（9 个，不补）

`PUT` 语义为「缺省不修改」：LogoutRequest、UserUpdateRequest、AccountProfileUpdateRequest、RoleUpdateRequest、MenuUpdateRequest、DictTypeUpdateRequest、DictItemUpdateRequest、DeptUpdateRequest、PostUpdateRequest、NoticeUpdateRequest（含 NoticeUpdateRequest 共 10 个，其中 LogoutRequest 连带确认）。这些保持现状；报告在覆盖报告里登记即可。

### 1.4 组合 schema（1 个）

`NoticeDetail` 是 `allOf` 组合（自身无 properties），`required` 不适用；其范围明细经引用 `Notice` + 自有 `scopes` 表达，无需处理。

## 2. 错误码未登记（7 个，全局缺失）

实现三端源码各有 58 个错误码且集合一致；契约文本登记 53 个。以下 7 个在契约全文（含版本注记）中**零提及**：

| 错误码 | Nest 抛出点 | 影响 |
| --- | --- | --- |
| `REFRESH_TOKEN_INVALID` | auth.service（refresh 轮换 / 重放） | 401；契约已声明 401 响应但未写明该码 |
| `MENU_NOT_FOUND` | menus.service（get / update / add-child / delete） | 404；`GET /menus/{id}` 等未声明 404 |
| `DICT_TYPE_NOT_FOUND` | dict.service（详情 / 更新 / 删除 / items 路由） | 404 |
| `DICT_ITEM_NOT_FOUND` | dict.service（items 更新 / 删除） | 404 |
| `LOG_NOT_FOUND` | logs.service（详情 / 删除） | 404；契约未声明 404 |
| `UNAUTHORIZED` | 全局 AuthGuard（未携带 / 无效令牌） | 401；`components.responses.Unauthorized` 未写 example code |
| `FORBIDDEN` | 全局 PermissionsGuard / 演示守卫外的 403 路径 | 403；`components.responses.Forbidden` 未写 example code |

> 计划文档 §2.1 记「6 个未登记」，实测为 7（`UNAUTHORIZED` / `FORBIDDEN` 是框架级守卫码，初版口径未计入）。以本表为准。

## 3. 按操作缺失的错误响应声明

判定口径：Nest 实际抛出、但**该操作的 responses / 描述 / examples 均未提及**的码（部分码在契约其它位置已登记，仅本操作漏声明；`<<全局>` 标记为 §2 的全局缺失）。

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

**系统性结论**：401（`Unauthorized`）、403（`Forbidden`）、400 校验（`ValidationError`）、404 详情类（部分已声明）、429 限流的**响应组件本身已存在**（components.responses 六件套），缺口集中在：① 组件未绑定到个别操作（漏 `$ref`）；② 业务码未写进操作的描述 / examples。补强以「每操作补齐 4xx 声明 + 全局登记 7 码」为完整口径。

## 4. 请求体可空性缺口（A1 新发现，1 处）

| schema.属性 | 契约现状 | Nest 实际 | 证据 |
| --- | --- | --- | --- |
| `DeptCreateRequest.code` / `DeptUpdateRequest.code` | `type: string`（无 nullable） | 接受 null：创建 = 不设置编码；更新 = 清空 | `depts.service.ts:389`（`dto.code ?? null`）、`:434`（`undefined ? existing : dto.code`）；Nest DTO 声明 `code?: string | null`；四端业务代码以 `values.code || null` 提交 |
| `DeptUpdateRequest.parentId` / `leaderId` | 已有 nullable | — | 无缺口 |

> A1 处置：四端别名层对该字段做了注释锚点的过渡放宽（`string | null`，纯类型层）；契约补上 nullable 后删除覆盖。

## 5. 补强方案（确认后执行，契约升 v1.14.8）

| 步骤 | 内容 | 风险控制 |
| --- | --- | --- |
| ① | 全局登记 7 个错误码（§2）：`components.responses.Unauthorized` / `Forbidden` 补 example code；各操作按 §3 表补齐 4xx 声明 | 纯文档，无运行时行为变化 |
| ② | §1.1 + §1.2 补 required（含 Notification 键不全项） | 按契约测试套件验证：补强后三目标结构校验全绿才提交（先补 Nest，Next / Nuxt 复测） |
| ③ | `DeptCreateRequest.code` / `DeptUpdateRequest.code` 补 `nullable: true`（§4） | 同上；四端别名层删除过渡覆盖 |
| ④ | `MenuNode.children` 是否进 required 由实测决定（叶子节点是否恒返空数组） | 实测记录进 mechanisms |
| ⑤ | 版本注记追加 v1.14.8 行；`openapi-design.md` 变更记录表追加；AGENTS §19 / requirements / 文档站版本号同步 | 同 A0 的出处清单 |
| ⑥ | Next / Nuxt 的 X1–X3 差异**不收敛**（保持豁免登记），是否对齐另立决策（计划 §10.2 第 17 项） | — |

**执行顺序**：① → ② → ③ 一次性进契约；随后 A2 后半按 CASE-PLAN.md 写断言，在三目标上全绿后本阶段验收。

## 6. 契约测试套件的依赖评审（A2 开工前登记）

| 依赖 | 版本 | 用途 | nullable 证据 | 状态 |
| --- | --- | --- | --- | --- |
| `vitest` | 4.1.12（与各端同版精确锁） | 测试框架 | — | 已装（tests/package.json，骨架可运行） |
| `ajv` + OpenAPI 3.0→JSON Schema 转换层 | ajv 8（TS 生态最成熟） | 200/201 响应体按契约 schema 校验 | 3.0.3 的 `nullable: true` 非标准 JSON Schema 关键字——转换层需把 `nullable` 展开为 `type: [T, "null"]`（或 draft-04 兼容写法）；132 处 nullable + `$ref` 循环引用（MenuNode.children）需可解 | **候选；断言阶段先用真实契约原型验证后再定稿入库**（临时分析项目验证，不提前装进 tests/） |

> 无现成替代的结论不变（仓库无任何 Schema 校验能力）；最终选型随 A2 断言阶段的首次实测定稿并在此登记。
