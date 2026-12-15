/**
 * 与 NestJS API（openapi.yaml，契约唯一事实来源）对齐的接口类型。
 *
 * 自契约基建 A1（2026-12-13）起，业务类型一律由契约生成物**别名**而来，不再手写结构：
 * - 生成物 `api-types.generated.ts` 由 `pnpm gen:api-types`（openapi-typescript）从
 *   `apps/nest/openapi/openapi.yaml` 生成，CI 校验漂移，禁止手改；
 * - 本文件保留既有全部导出名（346 个文件的 `@/lib/api-types` import 一行不动），
 *   内部改为别名层；
 * - 契约中没有对应命名 schema 的客户端基建类型（信封 / 查询参数）继续手写，
 *   在下方以「基建类型」注释块与别名层区分。
 *
 * A2 契约补强（v1.14.8）已为响应实体补齐 `required`，A1 过渡期的 RequiredFields
 * 收窄与嵌套 $ref 重指向已全部简化为直接别名。
 */
import type { components } from "./api-types.generated";

type S = components["schemas"];

/* ---------------------------------------------------------------------------
 * 基建类型（手写：契约无对应命名 schema）
 * ------------------------------------------------------------------------- */

/** 统一响应体（后端全局拦截器：{data}） */
export interface ApiEnvelope<T> {
  data: T;
}

/** 列表响应体（后端全局拦截器：{data, pagination}） */
export interface ApiListEnvelope<T> {
  data: T[];
  pagination: S["Pagination"];
}

/** 列表通用查询参数（后端各 QueryDTO 均含 page/pageSize，多数含 search） */
export interface ListQueryParams {
  page?: number;
  pageSize?: number;
  search?: string;
  [key: string]: unknown;
}

/* ---------------------------------------------------------------------------
 * 认证与权限
 * ------------------------------------------------------------------------- */

/** 后端错误响应（契约 Error schema）：{code, message} */
export type ApiError = S["Error"];

/** 认证用户（/auth/login、/auth/me 返回） */
export type AuthUser = S["AuthUser"];

export type LoginResponse = S["LoginResponse"];

/**
 * 演示快捷登录种类（契约 v1.10.0 POST /auth/demo-login）：
 * admin = 「系统管理员」演示角色随机一人；random = 其余演示角色两级随机。
 */
export type DemoLoginKind = S["DemoLoginRequest"]["kind"];

/** 刷新响应（v1.2：refreshToken 轮换，旧 token 作废；v1.14.7 外提为命名 schema） */
export type RefreshResponse = S["RefreshResponse"];

/** 菜单节点（/menus 树，路由层的导航数据源） */
export type MenuNode = S["MenuNode"];

/** 权限点（/permissions） */
export type PermissionItem = S["PermissionItem"];

/* ---------------------------------------------------------------------------
 * 用户
 * ------------------------------------------------------------------------- */

/** 用户状态（users.status） */
export type UserStatus = NonNullable<S["User"]["status"]>;

/** 用户角色摘要（users 响应内嵌的 roles 数组项；v1.14.7 外提为命名 schema） */
export type UserRoleSummary = S["UserRoleSummary"];

/** 用户实体（/users；tags 可为 null——契约 v1.14.7 对齐 Nest 实际行为） */
export type User = S["User"];

/** 用户关联岗位摘要（契约 v1.6.0；v1.14.7 外提为命名 schema） */
export type UserPostSummary = S["UserPostSummary"];

/** 创建用户请求体（契约 v1.4.4：username 创建后不可变更；v1.6.0 组织中心关联字段） */
export type CreateUserInput = S["UserCreateRequest"];

/** 更新用户请求体（契约 v1.4.4：不含 username/password——改密走 POST /users/:id/reset-password） */
export type UpdateUserInput = S["UserUpdateRequest"];

/* ---------------------------------------------------------------------------
 * 我的账户（契约 v1.5.0，/account/* 自助接口）
 * ------------------------------------------------------------------------- */

/** 我的账户详情（GET /account/profile） */
export type AccountProfile = S["AccountProfile"];

/** PUT /account/profile 请求体（字段缺省表示不修改） */
export type UpdateAccountProfileInput = S["AccountProfileUpdateRequest"];

/** PUT /account/email 请求体（需当前密码确认） */
export type UpdateAccountEmailInput = S["AccountEmailUpdateRequest"];

/** PUT /account/password 请求体（成功后全端强制下线，需重新登录） */
export type UpdateAccountPasswordInput = S["AccountPasswordUpdateRequest"];

/* ---------------------------------------------------------------------------
 * 角色与菜单
 * ------------------------------------------------------------------------- */

/** 角色关联用户摘要（管理列表回填；按分配时间倒序最多 3 个） */
export type RoleReader = S["RoleReader"];

/** 角色实体（/roles） */
export type Role = S["Role"];

/** 创建角色请求体（code 创建后不可修改） */
export type SaveRoleInput = S["RoleCreateRequest"];

/** 角色菜单授权项（PUT /roles/:id/menus 请求体与 GET 响应共用结构） */
export type RoleMenuGrant = S["RoleMenuPermission"];

/** 角色菜单授权响应/请求载荷 */
export type RoleMenusPayload = S["RoleMenusResponse"];

/* ---------------------------------------------------------------------------
 * 字典
 * ------------------------------------------------------------------------- */

/** 字典类型（/dict/types） */
export type DictType = S["DictType"];

/** 字典项（/dict/types/:code/items；后端视图不含时间字段） */
export type DictItem = S["DictItem"];

/* ---------------------------------------------------------------------------
 * 日志
 * ------------------------------------------------------------------------- */

/** 日志类型（logs.type，对应页面 4 个 Tab） */
export type LogType = NonNullable<S["Log"]["type"]>;

/** 日志实体（/logs，列表与详情同构；v1.4.8 起带操作人摘要） */
export type Log = S["Log"];

/* ---------------------------------------------------------------------------
 * 组织中心（契约 v1.6.0 阶段 1/2，/org/*）
 * ------------------------------------------------------------------------- */

/** 组织状态（depts.status / posts.status） */
export type DeptStatus = NonNullable<S["Dept"]["status"]>;

/** 组织实体（/org/depts，含联查摘要） */
export type Dept = S["Dept"];

/** 组织树节点（/org/depts/tree） */
export type DeptTreeNode = S["DeptTreeNode"];

/** 创建组织请求体（parentId 为 null 表示顶级组织；code 为 null 表示不设置编码——契约 v1.14.8 补 nullable） */
export type DeptCreateInput = S["DeptCreateRequest"];

/** 更新组织请求体（parentId 语义：缺省不改；null 移为顶级；非 null 移到该组织下；code null 清空） */
export type DeptUpdateInput = S["DeptUpdateRequest"];

/** 拖拽排序单项（PATCH /org/depts/sort；v1.14.7 外提为命名 schema） */
export type DeptSortItem = S["DeptSortItem"];

/** 岗位类别（posts.category，契约 v1.6.0） */
export type PostCategory = NonNullable<S["Post"]["category"]>;

/** 岗位实体（/org/posts，含所属组织路径与在职人数；契约 v1.6.0） */
export type Post = S["Post"];

/** 创建岗位请求体 */
export type PostCreateInput = S["PostCreateRequest"];

/** 更新岗位请求体（字段缺省表示不修改） */
export type PostUpdateInput = S["PostUpdateRequest"];

/** 在职状态（users.employment_status，契约 v1.6.0；与账号启停 status 正交） */
export type EmploymentStatus = NonNullable<S["User"]["employmentStatus"]>;

/** 人员通讯录条目（/org/directory 与 /org/posts/:id/members 共用；契约 v1.6.0） */
export type DirectoryEntry = S["DirectoryEntry"];

/* ---------------------------------------------------------------------------
 * 公告 + 站内信（契约 v1.7.0 阶段 3，/notices /notifications）
 * ------------------------------------------------------------------------- */

/** 发布范围类型（dept 按组织 / post 按岗位 / user 按具体人员） */
export type NoticeScopeType = S["NoticeScopeType"];

/** 公告状态：draft（含定时未到）/ published / withdrawn（撤回） */
export type NoticeStatus = NonNullable<S["Notice"]["status"]>;

/** 发布范围单项 */
export type NoticeScope = S["NoticeScope"];

/** 已读人员摘要（管理列表回填；按已读时间倒序最多 3 个） */
export type NoticeReader = S["NoticeReader"];

/** 公告实体（/notices，管理列表与我的公告共用；契约 v1.7.0） */
export type Notice = S["Notice"];

/** 公告详情（Notice 全字段 + 范围明细 + 当前用户阅读时间） */
export type NoticeDetail = S["NoticeDetail"];

/** 创建公告请求体（publishTime 缺省 = 立即发布；未来时间 = 定时草稿） */
export type NoticeCreateInput = S["NoticeCreateRequest"];

/** 更新公告请求体（缺省表示不修改；scopeTargets 为全量替换） */
export type NoticeUpdateInput = S["NoticeUpdateRequest"];

/** 已读/未读名单条目（/notices/:id/read-stats） */
export type NoticeReadStatEntry = S["NoticeReadStatEntry"];

/** 站内信通知（/notifications，铃铛数据源） */
export type AppNotification = S["Notification"];

/* ---------------------------------------------------------------------------
 * 概览统计（/stats/overview，契约 v1.11.0）
 * ------------------------------------------------------------------------- */

/** 概览统计序列点（date 为 UTC+8 日界 YYYY-MM-DD） */
export type StatsSeriesPoint = S["StatsSeriesPoint"];

/** 概览统计 KPI 计数组（迷你序列固定近 7 日） */
export type StatsKpis = S["StatsKpis"];

/** 角色占比切片 */
export type StatsRoleSlice = S["StatsRoleSlice"];

/** 最新公告条目（标题 + 时间 + 发布人显示名，不含正文） */
export type StatsNoticeItem = S["StatsNoticeItem"];

/** 最近操作日志条目（不含 email / IP；avatar 为操作人头像 URL，公开信息） */
export type StatsLogItem = S["StatsLogItem"];

/** Dashboard 概览统计（GET /stats/overview，只读聚合，任意已登录用户） */
export type StatsOverview = S["StatsOverview"];
