# 契约测试用例清单（阶段一 A2 前半交付物）

> **状态：已确认并执行（2026-12-13）**——断言套件按本清单落地于 `tests/contract/*.spec.ts`；契约补强随 v1.14.8 执行（见 GAP-REPORT §7）。本清单按 77 个操作列出黑盒场景。
> **阶段一验收后的补强（2026-12-13，契约 v1.14.10）**：① X4 由「宽松豁免」收紧为「确实没有实现」的判据（见 §2）；② 列表排序由「不逐一断言值序」改为实断言（见 §0 第 7 条与 §4 usersList / deptsList / postsList / directoryList / noticesList 行）；③ 共享 404 组件改为五条命名示例，`MENU_NOT_FOUND` / `DICT_ITEM_NOT_FOUND` / `LOG_NOT_FOUND` 现在可从契约机器读取。
> 硬性规则源：`docs/archive/plan-java-svelte.md` §4 A2；本文不重复规则，只落场景。
> 场景来源标注：〔e2e〕= 自 Nest e2e 的 HTTP 用例改写（文件名见括号）；〔新增〕= 契约 / 实现对账得出、e2e 未覆盖。

## 0. 断言口径（对全部用例生效）

1. **先验证响应是 JSON**：Next / Nuxt 未实现 `/health`（契约明示不对等实现）之外的路径不会缺——但非 JSON 响应（HTML 错误页）一律记为失败。
2. **结构按契约校验**：200 响应体按契约 schema 校验（信封 `{data}` / `{data, pagination}` 形状 + schema 属性；本仓所有写操作成功码均为 200，仅 logout 为 204）。
3. **校验类错误只断言 `状态码 + code`**，不断言 `message` 文案（Nest 的校验文案来自 class-validator 英文默认值，三端不同源）。
4. **易变字段只断言键存在**：`createdAt` / `updatedAt` / `lastLoginAt` / `publishTime` / `readAt` / `ip` / `userAgent` / `entryDate`（沿用 `contract-diff` 的 VOLATILE_KEYS 8 项）。
5. **位掩码字段**：断言为十进制正数字符串；唯一例外 `GET /permissions` 的 `bits` 是数字类型。super_admin 全量位断言 `9223372036854775807`。
6. **数据为空时信封是 `{ data: null }`**，不是缺字段。
7. **列表排序断言「参数真的生效」而不猜排序规则**：同一唯一列取 `order=asc` 与 `order=desc`，断言后者恰为前者逆序（唯一列下全序确定，与数据库 collation 无关）；非白名单 `sort` 值断言与「不带 sort」结果完全一致（契约 v1.14.10：静默回落默认列，不返回 400）。断言前要求 `pagination.total <= pageSize`，保证单页覆盖全量，避免分页下逆序判据失真。

## 1. 实例矩阵

| 实例 | DEMO_MODE | THROTTLE_ENABLED | 跑什么 |
| --- | --- | --- | --- |
| 主实例 | false | false | 除 D1–D3、R1 外的全部用例 |
| 守卫实例 | true | true | D1–D3（演示模式）、R1（限流）、只读守卫抽查 |

- 每个目标（Nest / Next / Nuxt）各起主、守卫两个实例；同一 PostgreSQL 容器每目标一库。
- Next / Nuxt 无 `/health`，主实例健康检查用各自实现的可达路径（或登录端点探测）。

## 2. 豁免清单（显式登记，不视为契约违背）

| # | 差异 | 对哪些目标豁免 | 依据 |
| --- | --- | --- | --- |
| X1 | `GET /permissions` 的 `EXPORT` label：Nest 中文「导出」，Next / Nuxt 英文键名 | Next、Nuxt | 已登记既有差异 |
| X2 | `GET /users` 的 `tags`：Nest 可能 `null`，Next / Nuxt 归一为 `[]` | Next、Nuxt | 已登记；契约 v1.14.7 以 Nest 口径为准（nullable） |
| X3 | `PUT /account/profile` 的 `phone` 空串：Nest 400，Next / Nuxt 归一为 `null` 后正常 | Next、Nuxt | 已登记 |
| X4 | `GET /health` 只有 Nest 有 | Next、Nuxt | 契约明示（Nest 保活专用）。判据（v1.14.10 收紧）：响应**不能是 JSON**（两端若照契约实现必返回 `application/json` + `{ data }`），状态码接受平台实测形态——Next 404 HTML、Nuxt 200 应用外壳 HTML（SPA 兜底对未知 `/api` 路径不返回 404） |
| X5 | 接口限流只有 Nest 有 | Next、Nuxt | R1 用例只对 Nest 主……守卫实例跑 |
| X6 | API 访问日志只有 Nest 有 | 三端（测试不校验日志落库） | 白盒范畴，留在 Nest e2e |
| X7 | 公告定时发布触发方式：Nest 每分钟定时任务，Next / Nuxt 访问列表时补触发 | 断言口径统一为「轮询等结果」 | 三端最终状态一致 |
| X8 | 进程内定时任务（日志 / 刷新令牌清理）只有 Nest 有 | 三端 | B5 前不进契约测试 |

## 3. 夹具（一律走 API 创建，不直写数据库）

| 夹具 | 构造方式 |
| --- | --- |
| 管理员会话 | `authLogin`（seed admin） |
| 受限角色（仅 SEARCH 位） | `rolesCreate` + `rolesUpdateMenus`（对演示菜单授 SEARCH 位） |
| 受限用户（挂受限角色） | `usersCreate` |
| 组织 / 岗位夹具 | `deptsCreate` / `postsCreate`（用后软删清理） |
| 公告夹具 | `noticesCreate`（draft / published / withdrawn 三态各一） |

## 4. 用例（按模块；每操作 S 编号唯一）

### System（1 操作）

| 操作 | 场景 | 断言要点 | 来源 |
| --- | --- | --- | --- |
| getHealth `GET /health` | S1 免鉴权 200 | 信封 `{status, uptimeSeconds, timestamp}`；免鉴权（无 token 亦可） | 〔e2e health〕 |
| | S2 安全响应头 | 横切安全头存在（common/security-headers 口径） | 〔e2e health〕 |
| | S3 对 Next / Nuxt 的豁免 | 目标无此路径，按 X4 豁免登记 | 契约明示 |

### Auth（5 操作）

| 操作 | 场景 | 断言要点 | 来源 |
| --- | --- | --- | --- |
| authLogin `POST /auth/login` | S1 成功 | 200 信封 `LoginResponse`：双令牌 + user；super_admin 权限位 = 全量位字符串 | 〔e2e auth〕 |
| | S2 用户名 trim | `"  admin  "` 登录成功 | 〔e2e auth〕 |
| | S3 空用户名 400 | `VALIDATION_ERROR` | 〔e2e auth〕 |
| | S4 错密码 401 | `INVALID_CREDENTIALS` | 〔e2e auth〕 |
| | S5 停用用户 401 | `USER_DISABLED` | 〔新增；契约 v1.4.7〕 |
| | S6 软删除用户 401 | `INVALID_CREDENTIALS`（命中失败同口径） | 〔新增；契约 v1.4.7〕 |
| | R1 限流 429 | 守卫实例：阈值内失败透出 401，超阈值 `TOO_MANY_REQUESTS` | 〔e2e throttler〕 |
| authLogout `POST /auth/logout` | S1 带 refreshToken 登出 204 | 空体；该 refreshToken 立即不可 refresh | 〔e2e auth〕 |
| | S2 不带 refreshToken 登出 204 | 撤销该用户全部会话 | 〔新增〕 |
| | S3 未鉴权 401 | `UNAUTHORIZED`（登出强制鉴权） | 〔新增〕 |
| authRefresh `POST /auth/refresh` | S1 轮换成功 | 200 新令牌对；旧 token 作废；新 accessToken 可用 | 〔e2e auth〕 |
| | S2 重放旧 refreshToken 401 | `REFRESH_TOKEN_INVALID` | 〔e2e auth〕 |
| | S3 并发轮换仅一路成功 | 10 并发：1×200 + 9×401 `REFRESH_TOKEN_INVALID` | 〔e2e auth〕 |
| | R2 限流 429 | 守卫实例（refresh 阈值宽于 login） | 〔e2e throttler〕 |
| authDemoLogin `POST /auth/demo-login` | D1 关闭演示模式 404 | 主实例返回 404 | 〔e2e demo〕 |
| | D2 kind=admin | 守卫实例：命中演示管理员角色（sys_admin）用户，永不命中 super_admin | 〔e2e demo〕 |
| | D3 kind=random | 守卫实例：两级随机命中池内用户；super_admin 永不进池 | 〔e2e demo〕 |
| | D4 只读守卫 | 守卫实例：未登录写请求 403 `DEMO_READONLY`（先于鉴权）；login / refresh / logout / demo-login / notifications 已读在白名单 | 〔e2e demo〕 |
| authMe `GET /auth/me` | S1 登录态 200 | `AuthUser` 结构（roles 为字符串数组、permissions 字符串） | 〔e2e auth〕 |
| | S2 未鉴权 401 | `UNAUTHORIZED`；伪造令牌同 401 | 〔e2e health / auth〕 |

### Account（6 操作）

| 操作 | 场景 | 断言要点 | 来源 |
| --- | --- | --- | --- |
| accountGetProfile | S1 200 结构 | `AccountProfile`（roles 元素 `{id,name,code}`） | 〔新增〕 |
| accountUpdateProfile | S1 改 displayName 成功 | 200 返回更新后 profile | 〔新增〕 |
| | S2 phone 空串 400 | Nest `VALIDATION_ERROR`；Next / Nuxt 按 X3 豁免（归一为 null 成功） | 〔已登记差异〕 |
| | S3 phone 非法格式 400 | `^1[3-9]\d{9}$` 口径 | 〔新增；契约 v1.8.1〕 |
| | S4 tags 超 10 个 400 | `VALIDATION_ERROR` | 〔新增〕 |
| accountUpdateEmail | S1 成功改邮箱 | 200 | 〔新增〕 |
| | S2 邮箱冲突 409 | `EMAIL_EXISTS` | 〔新增；契约 v1.5.0〕 |
| | S3 当前密码错 400 | `CURRENT_PASSWORD_INCORRECT` | 〔新增〕 |
| accountUpdatePassword | S1 成功改密 | 200；旧 accessToken 立即 401（tokenVersion +1）；新密码可登录 | 〔e2e password / token-version〕 |
| | S2 含用户名密码 400 | `PASSWORD_CONTAINS_USERNAME` | 〔e2e password〕 |
| | S3 与当前密码相同 400 | `PASSWORD_SAME_AS_OLD` | 〔e2e password〕 |
| | S4 格式非法 400 | 8-20 位 ASCII 可打印 + 字母数字 | 〔新增；契约 v1.8.0〕 |
| | S5 当前密码错 400 | `CURRENT_PASSWORD_INCORRECT` | 〔新增〕 |
| accountUploadAvatar | S1 成功 200 | **状态码 200**（A0 对账 #5：Nest 已加 `@HttpCode(200)`）；data 为 `AccountAvatarResponse` | 〔新增〕 |
| | S2 缺文件 400 | `AVATAR_FILE_INVALID` | 〔新增〕 |
| | S3 伪装文件 400 | 文本伪装图片被拒（魔数校验在黑盒可观察为 400） | 〔e2e avatar〕 |
| | S4 超限 413 | `AVATAR_FILE_TOO_LARGE` | 〔e2e avatar / 契约 v1.14.5〕 |
| accountDeleteAvatar | S1 删除置空 200 | avatar 为 null | 〔新增〕 |

### Permissions（1 操作）

| 操作 | 场景 | 断言要点 | 来源 |
| --- | --- | --- | --- |
| permissionsList | S1 200 结构 | `PermissionItem[]`；`bits` 为数字（全契约唯一特例）；EXPORT label 以 Nest 口径断言（Next / Nuxt 按 X1 豁免） | 〔新增〕 |

### Users（8 操作）

| 操作 | 场景 | 断言要点 | 来源 |
| --- | --- | --- | --- |
| usersList | S1 分页成功 | 信封 + `Pagination`；`User` 结构（`tags` 可为 null——X2 对 Next / Nuxt 豁免）；roles / posts 元素结构 | 〔新增 + e2e users-projection〕 |
| | S2 viewer SEARCH 位放行 | 受限角色可查列表 | 〔e2e rbac〕 |
| | P1 无 ADD/EDIT 位写操作 403 | `FORBIDDEN` | 〔e2e rbac〕 |
| | S3 search / sort 参数 | `search` 断言 200 + 结构；`sort` / `order` 按 §0 第 7 条实断言（username 唯一列 asc 逆序 = desc；非白名单值回落默认列） | 〔新增 + v1.14.10〕 |
| usersCreate | S1 成功 | 200 信封 `User`（缺省 status=active） | 〔新增〕 |
| | S2 username 冲突 409 | `USERNAME_EXISTS` | 〔新增〕 |
| | S3 email 冲突 409 | `EMAIL_EXISTS` | 〔新增〕 |
| | S4 roleIds 无效 400 | `VALIDATION_ERROR` | 〔新增〕 |
| | S5 roleIds 超 5 个 400 | `VALIDATION_ERROR` | 〔契约 v1.4.5〕 |
| usersBatchDelete `DELETE /users?ids=` | S1 成功 | data 为 null | 〔新增〕 |
| | S2 无效 ID 400 | `INVALID_OPERATION` | 〔契约 v1.4.8〕 |
| | S3 含受保护用户 403 | `ADMIN_USER_PROTECTED` / `SUPER_ADMIN_USER_PROTECTED` | 〔新增；契约 v1.4.6〕 |
| usersGet | S1 200 | `User` 全结构 | 〔新增〕 |
| | S2 404 | `USER_NOT_FOUND` | 〔新增〕 |
| usersUpdate | S1 成功 | 200 | 〔新增〕 |
| | S2 本人操作 400 | `SELF_OPERATION_FORBIDDEN` | 〔契约 v1.4.6〕 |
| | S3 admin 用户 403 | `ADMIN_USER_PROTECTED` | 〔契约 v1.4.6〕 |
| | S4 super_admin 绑定用户停用 403 | `SUPER_ADMIN_USER_PROTECTED`（操作者为超管时豁免——豁免分支也在 S4b 验证） | 〔契约 v1.4.6〕 |
| | S5 最后一个活跃超管摘绑 403 | `SUPER_ADMIN_LAST_PROTECTED` | 〔e2e super-admin〕 |
| | S6 有第二个活跃超管时摘绑放行 | 摘绑后原超管权限即时归零 | 〔e2e super-admin〕 |
| | S7 username 冲突 409 / email 冲突 409 | `USERNAME_EXISTS` / `EMAIL_EXISTS` | 〔新增〕 |
| usersDelete | S1 软删成功 | data null；列表不再出现 | 〔新增〕 |
| | S2 404 / 保护类 | `USER_NOT_FOUND` / v1.4.6 保护码 | 〔新增〕 |
| usersResetPassword | S1 成功 | 200；目标用户旧令牌失效（tokenVersion 联动） | 〔e2e token-version〕 |
| | S2 保护类 403 / 400 | v1.4.6 码族 | 〔新增〕 |
| | S3 密码策略 400 | `PASSWORD_CONTAINS_USERNAME` 等 | 〔e2e password〕 |
| usersUpdateStatus | S1 停用成功 | 200；目标旧 accessToken 立即 401；停用后登录 401 `USER_DISABLED` | 〔e2e token-version〕 |
| | S2 启用恢复 | 启用不额外递增 tokenVersion（旧新令牌语义） | 〔e2e token-version〕 |
| | S3 并发停用+重置 tokenVersion 精确 +2 | 两路并发后旧令牌仍 401、版本恰 +2 | 〔e2e token-version〕 |

### Roles（8 操作）

| 操作 | 场景 | 断言要点 | 来源 |
| --- | --- | --- | --- |
| rolesList | S1 分页 | `Role`：userCount / readers 仅列表回填 | 〔新增〕 |
| | S2 enabled 过滤 | 缺省返回全部（契约 v1.4.2） | 〔新增〕 |
| rolesCreate | S1 成功 | 200 `Role` | 〔新增〕 |
| | S2 name / code 冲突 409 | `ROLE_NAME_EXISTS` / `ROLE_CODE_EXISTS` | 〔新增〕 |
| rolesGet | S1 200 / S2 404 | `ROLE_NOT_FOUND` | 〔新增〕 |
| rolesUpdate | S1 成功（description null 清空、缺省保留） | 空更新保留 description；显式 null 清空 | 〔e2e role-description〕 |
| | S2 停用 super_admin 角色 403 | `SUPER_ADMIN_ROLE_PROTECTED` | 〔e2e super-admin〕 |
| | S3 名称冲突 409 | `ROLE_NAME_EXISTS`；code 创建后不可修改，不在更新请求 schema 中 | 〔新增〕 |
| rolesDelete | S1 成功 | 200 | 〔新增〕 |
| | S2 在用角色 409 | `ROLE_IN_USE` | 〔新增〕 |
| | S3 super_admin 403 | `SUPER_ADMIN_ROLE_PROTECTED` | 〔e2e super-admin〕 |
| rolesListUsers | S1 200 名单 | `DirectoryEntry[]`（未删除且非离职） | 〔契约 v1.13.0〕 |
| | S2 404 | `ROLE_NOT_FOUND` | 〔新增〕 |
| rolesGetMenus | S1 200 | `RoleMenusResponse` | 〔新增〕 |
| | S2 404 | `ROLE_NOT_FOUND` | 〔新增〕 |
| rolesUpdateMenus | S1 成功 | 200 | 〔新增〕 |
| | S2 无 GRANT 位 403 | `FORBIDDEN`（v1.4.4 起 GRANT） | 〔新增〕 |
| | S3 部分 menuId 不存在 400 | `INVALID_OPERATION` | 〔新增〕 |
| | S4 super_admin 403 | `SUPER_ADMIN_ROLE_PROTECTED` | 〔e2e super-admin〕 |
| | S5 受限 GRANT 越界 400 | 不得授出菜单未声明 / 自身没有的位；范围内 SEARCH 成功 | 〔新增〕 |

### Menus（7 操作）

| 操作 | 场景 | 断言要点 | 来源 |
| --- | --- | --- | --- |
| menusTree | S1 登录态树 | `MenuNode[]`：含 `userPermissions`；可见性按角色过滤（受限用户看不到未授权菜单） | 〔新增 + e2e rbac〕 |
| | S2 停用 / 隐藏节点 | 超管可见；未授权受限用户不可见；`userPermissions` 仍为 null | 〔新增〕 |
| menusCreate | S1 成功 | 200 `MenuNode` | 〔新增〕 |
| | S2 to 校验 | `MENU_TO_INVALID` 400（格式）；`MENU_TO_EXISTS` 409（唯一） | 〔新增〕 |
| | S3 sort 非负整数 400 | `VALIDATION_ERROR` | 〔e2e m1-validation〕 |
| menusManageTree | S1 全量树 | 含停用 / 隐藏节点（与 menusTree 的过滤差异断言） | 〔新增〕 |
| menusGet | S1 200 / S2 404 | `MENU_NOT_FOUND` | 〔新增〕 |
| menusUpdate | S1 成功 / S2 校验 | 空更新保留字段；同 menusCreate 的 to / sort 口径 | 〔新增〕 |
| menusDelete | S1 成功 | 200 | 〔新增〕 |
| | S2 有子级 409 | `MENU_HAS_CHILDREN` | 〔新增〕 |
| menusAddChild | S1 成功 / S2 校验 | 返回 `MenuNode` 且 parentId 正确；同 menusCreate 的 to / sort 口径（`sort < 0` 400 `VALIDATION_ERROR`） | 〔新增 + v1.14.13〕 |

### Dict（9 操作）

| 操作 | 场景 | 断言要点 | 来源 |
| --- | --- | --- | --- |
| dictTypesList | S1 分页 | `DictType[]` | 〔新增〕 |
| dictTypesCreate | S1 成功 / S2 code 冲突 409 | `DICT_TYPE_CODE_EXISTS` | 〔新增〕 |
| dictTypesGet | S1 200 / S2 404 | `DICT_TYPE_NOT_FOUND`（全局缺失码，断言按实现现状 + 缺口清单裁决后口径） | 〔新增〕 |
| dictTypesUpdate | S1 成功 / S2 冲突 | 同上 | 〔新增〕 |
| dictTypesDelete | S1 成功 / S2 在用 409 | `DICT_TYPE_IN_USE`；404 `DICT_TYPE_NOT_FOUND` | 〔新增〕 |
| dictItemsList | S1 列表 | `DictItem[]`（视图无时间字段） | 〔新增〕 |
| dictItemsCreate | S1 成功 / S2 冲突 409 | `DICT_ITEM_VALUE_EXISTS` / `DICT_ITEM_LABEL_EXISTS` | 〔新增〕 |
| dictItemsUpdate | S1 成功 / S2 冲突 | 同上 | 〔新增〕 |
| dictItemsDelete | S1 成功 / S2 404 | `DICT_ITEM_NOT_FOUND` | 〔新增〕 |

### Logs（4 操作）

| 操作 | 场景 | 断言要点 | 来源 |
| --- | --- | --- | --- |
| logsList | S1 分页 | `Log`：操作人摘要四字段 + type 枚举 | 〔新增〕 |
| | S2 type 过滤 | 四类枚举过滤 200 | 〔新增〕 |
| logsBatchDelete | S1 成功 | data null | 〔新增〕 |
| | S2 超 200 ID 400 | `VALIDATION_ERROR` | 〔e2e logs-batch-limit〕 |
| | S3 无效 ID 400 | `INVALID_OPERATION` | 〔e2e logs-batch-limit〕 |
| logsGet | S1 200 / S2 404 | `LOG_NOT_FOUND`（全局缺失码） | 〔新增〕 |
| logsDelete | S1 成功 | 200 | 〔新增〕 |

### Depts（7 操作）

| 操作 | 场景 | 断言要点 | 来源 |
| --- | --- | --- | --- |
| deptsTree | S1 全量树 | `DeptTreeNode[]`（leaderId / leaderAvatar 字段） | 〔新增〕 |
| deptsList | S1 分页 | `Dept[]` | 〔新增〕 |
| | S2 sort / order | 按 §0 第 7 条实断言（name 唯一列 asc 逆序 = desc；非白名单值回落默认列 sort） | 〔v1.14.10〕 |
| deptsCreate | S1 成功 | 200 | 〔新增〕 |
| | S2 name / code 冲突 409 | `DEPT_NAME_EXISTS` / `DEPT_CODE_EXISTS` | 〔新增〕 |
| | S3 code / parentId 空串 400 | `VALIDATION_ERROR`（null 仍进业务校验） | 〔e2e m1-validation〕 |
| | S4 parent 不存在 / 防环 400 | `DEPT_NOT_FOUND` / `DEPT_PARENT_INVALID` | 〔新增〕 |
| deptsSort | S1 成功 | 200 | 〔新增〕 |
| | S2 跨级防环 400 | `DEPT_PARENT_INVALID` / `INVALID_OPERATION` | 〔新增〕 |
| deptsGet | S1 200 / S2 404 | `DEPT_NOT_FOUND` | 〔新增〕 |
| deptsUpdate | S1 成功 / S2 校验冲突 | 同 create 口径 | 〔新增〕 |
| deptsDelete | S1 成功 | 200 软删 | 〔新增〕 |
| | S2 三级阻断 | `DEPT_HAS_CHILDREN` / `DEPT_HAS_POSTS` / `DEPT_HAS_ACTIVE_USERS`（按序） | 〔契约 v1.6.0〕 |

### Posts（6 操作）

| 操作 | 场景 | 断言要点 | 来源 |
| --- | --- | --- | --- |
| postsList | S1 分页 | `Post[]`（deptPath） | 〔新增〕 |
| | S2 sort / order | 按 §0 第 7 条实断言（name 唯一列 asc 逆序 = desc） | 〔v1.14.10〕 |
| postsCreate | S1 成功 / S2 name 冲突 409 | `POST_NAME_EXISTS`；deptId 校验 `DEPT_NOT_FOUND` | 〔新增〕 |
| postsGet | S1 200 / S2 404 | `POST_NOT_FOUND` | 〔新增〕 |
| postsUpdate | S1 成功 / S2 冲突 | 同 create | 〔新增〕 |
| postsDelete | S1 成功 / S2 在用 | `POST_HAS_ACTIVE_USERS` | 〔新增〕 |
| postsListMembers | S1 在职名单 | `DirectoryEntry[]`（未删除且非离职） | 〔新增〕 |

### Directory（1 操作）

| 操作 | 场景 | 断言要点 | 来源 |
| --- | --- | --- | --- |
| directoryList | S1 分页 | `DirectoryEntry[]`；employmentStatus 缺省 employed、离职默认不展示；deptId 递归含下级 | 〔新增〕 |
| | S2 sort / order | 按 §0 第 7 条实断言（username 唯一列 asc 逆序 = desc） | 〔v1.14.10〕 |

### Notices（9 操作）

| 操作 | 场景 | 断言要点 | 来源 |
| --- | --- | --- | --- |
| noticesList | S1 管理列表 | `Notice[]`：scopes / readers 回填、readRate | 〔新增〕 |
| | S2 置顶与排序 | 置顶恒排在普通公告之前（即使 createdAt 更晚）；title asc 逆序 = desc（无置顶干扰的样本） | 〔v1.14.10〕 |
| noticesCreate | S1 立即发布 | 200；status=published | 〔新增〕 |
| | S2 定时发布 | publishTime 未来 → status=draft；**轮询等结果**（X7：三端触发方式不同，最终状态一致） | 〔新增；X7〕 |
| | S3 校验 | content 非空 / scopeTargets 结构 | 〔新增〕 |
| noticesMine | S1 我的公告 | `myReadAt` 字段 | 〔新增〕 |
| noticesGet | S1 详情自动记已读 | 进详情后 unread-count 递减（副作用经 notificationsUnreadCount 验证） | 〔新增〕 |
| | S2 范围外 403 | `NOTICE_NOT_VISIBLE` | 〔新增〕 |
| noticesUpdate | S1 成功 | 200 | 〔新增〕 |
| noticesDelete | S1 软删 | 200 | 〔新增〕 |
| noticesWithdraw | S1 撤回 | 200；status=withdrawn；**同事务清理对应站内信**（withdraw 后目标用户 notifications 查无该条） | 〔e2e notice-state〕 |
| | S2 非 published 撤回 409 | `NOTICE_NOT_PUBLISHED` | 〔新增〕 |
| noticesReadStats | S1 已读/未读名单 | `NoticeReadStatEntry[]` 分页；未读 Tab 的 readAt 为 null | 〔新增〕 |
| noticesRemind | S1 催办成功 | data `{remindedCount}`；站内信落库 | 〔新增〕 |
| | S2 非 published 409 | `NOTICE_NOT_PUBLISHED` | 〔e2e notice-state〕 |
| | S3 催办过频 409 | `NOTICE_REMIND_TOO_FREQUENT` | 〔新增〕 |

### Notifications（4 操作）

| 操作 | 场景 | 断言要点 | 来源 |
| --- | --- | --- | --- |
| notificationsList | S1 分页 | `Notification[]`（type 枚举三类） | 〔新增〕 |
| notificationsUnreadCount | S1 红点 | `{count}` | 〔新增〕 |
| notificationsReadAll | S1 全部已读 | data null；unread-count 归零 | 〔新增〕 |
| notificationsMarkRead | S1 单条已读 | data null | 〔新增〕 |

### Stats（1 操作）

| 操作 | 场景 | 断言要点 | 来源 |
| --- | --- | --- | --- |
| statsOverview | S1 200 结构 | `StatsOverview`：kpis 11 字段 + 序列 | 〔新增〕 |
| | S2 UTC+8 日界 | **避开零点前后运行**（时序约定）；日界口径以 e2e 已验的 UTC+8 为准，CI 里只做结构 + 序列长度断言 | 〔e2e stats-overview + 约定〕 |

## 5. 覆盖报告口径

77 个操作逐个标注「已覆盖」（有至少一个 S 场景）或「有意不覆盖及原因」。上表全部操作均给出场景，未出现无场景操作；A2 后半写断言时按此表逐条实现并生成机器可读的覆盖报告（CI 产出）。

## 6. 已知限制

- 本机无 PostgreSQL / Docker：断言在 CI 迭代（每次推送等 CI）。
- `/exception/*` 三个菜单在 seed 与迁移里无来源（计划 §10.5）：相关菜单可见性用例只能对线上库手工验证，CI 环境不含。
- 通知 / 公告「已读副作用」类断言依赖读-写-读序列，注意守卫实例与主实例数据库隔离，不共享状态。
