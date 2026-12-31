# 功能矩阵 — 跨技术栈功能对齐状态

> 本文件记录 Better Admin 各功能模块在各前端实现中的完成状态：五个前端（React / Vue / Next.js / Nuxt / Svelte）30 项功能全部对齐（Svelte 的 Playground 为 9 页演示 + 1 页不支持提示）；「NestJS API」与「Java API」两列追踪两个平行后端的契约实现（Java 已合入 `main`，只交付代码、不部署）。
> **每次新增功能或完成模块迁移时，必须同步更新本文件。**

***

## 里程碑代号

> Vue / Nuxt 两端的 M 编号**语义不同**，按端对照；Phase 为全端共用。

| 代号 | 内容 |
| --- | --- |
| **Vue M0-M4** | M0 工程基建与骨架 → M1 六模块 RBAC → M2 组织中心 8 项 → M3 偏好 / 多标签 / 列设置 / 我的账户 / 命令面板 → M4 文档收尾与本地冒烟 |
| **Nuxt M0-M5** | M0 基建 + 认证最小闭环 → M1 服务端全量移植 → M2 核心系统管理六模块 → M3 组织中心 + 我的账户 → M4 偏好 / 多标签 / 路由 VT / 命令面板 → M5 上线收官 |
| **Phase A / B** | Playground 演示场：菜单树定义与占位页 → React 基准先行、五端对齐（现为 10 页） |
| **Phase 0 / C** | 演示环境加固（只读守卫 / 快捷登录 / 数据重置）→ Dashboard 概览对齐 |
| **Svelte M0-M4** | M0 工程基建与骨架 → M1 认证 / 我的账户 / 六个核心管理模块 → M2 组织中心 8 项 + Dashboard → M3 偏好 / 多标签 / 列设置 / 命令面板 / 路由动画 → M4 Playground（10 路由）与文档收尾 |

***

## 状态标记

- ✅ 已完成（功能上线）
- 🔧 开发中 / 已实现待上线
- ❌ 未实现
- ⬜ 不适用（该技术栈无需实现）

***

## 核心业务模块

| 模块 | React | Next.js | Vue | Nuxt | Svelte | NestJS API | Java API | 备注 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 认证（登录/登出/刷新/me） | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | Next.js 用 httpOnly Cookie，其余 Bearer Token；双 Token 会话 + refresh 轮换（旧令牌重放 401）；401 自动刷新与并发去重；路由守卫与菜单可见性联动 |
| 演示模式（快捷登录 / 只读守卫） | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | `DEMO_MODE=true` 时服务端只读守卫拦截非白名单写请求（403 `DEMO_READONLY`），`POST /auth/demo-login` 提供管理员 / 随机用户快捷登录（超管不进池）；五前端登录页双按钮 + 本地化提示 |
| 我的账户（资料/邮箱/密码/头像） | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 含头像裁剪与 Supabase Storage 中转；密码策略 8-20 位 / 字母+数字 / 不含用户名 / 不与原密码相同；Vue 个人标签用 UInputTags |
| 用户管理 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | CRUD + 状态 + 重置密码 + 批量删除；禁止移除最后一个活跃 super_admin（403 `SUPER_ADMIN_LAST_PROTECTED`）；非超管只能授予自身权限子集（403 `ROLE_ASSIGNMENT_FORBIDDEN`） |
| 角色管理 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | CRUD + 菜单授权 + super_admin 保护；关联用户列 + `GET /roles/{id}/users` 分页名单穿透 |
| 权限管理（只读） | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 位掩码枚举字典（10 个权限点），只读 |
| 菜单管理 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 树形 CRUD + add-child + 搜索；编辑防环；sort 非负校验 |
| 字典管理 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 类型 + 项双栏 CRUD；业务字典缓存（保存回填），字典缺失时内置枚举降级 |
| 日志管理 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 列表 + 详情 + 批量删除；类型以字典 `log_type` 为真源 |
| Dashboard 概览 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 单一聚合接口 `GET /stats/overview`（`loginTrend` 固定近 30 日，7/30 日区间前端本地截取）；欢迎横幅 + 4 KPI 卡 + 登录趋势面积图 + 角色占比环形图 + 最近动态 + 最新公告；图表库：React / Next 用 recharts、Vue 用 Unovis、Nuxt 用 nuxt-charts、Svelte 用 Unovis |

## 组织中心模块

| 模块 | React | Next.js | Vue | Nuxt | Svelte | NestJS API | Java API | 备注 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 组织管理 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 左树右表 + 同级拖拽排序（整组重编号）+ 关键词确认删除 + 负责人滚动加载选择；负责人列 UserInfo 头像 + 姓名；React / Next 支持键盘拖拽（Vue / Nuxt 用 sortablejs 无键盘能力，已知差异） |
| 岗位管理 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | CRUD + 在职成员穿透抽屉；DeptTreeSelect 筛选 |
| 人员通讯录 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 组织树筛选（`?deptId=` URL 同步）+ 服务端分页 + EXPORT 位门控 |
| 公告管理 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | Tiptap 富文本 + 三粒度发布范围 + 定时发布 + 撤回 + 催读；已读 / 未读名单 |
| 我的公告 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | 左列表右详情（`?noticeId=` 驱动选中）+ 阅读状态筛选 + 标题搜索 + 分页；进详情记首次已读 |
| 站内信通知 | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | Header 铃铛 + 未读数轮询（60s）+ 已读；详情 `/org/notices/:id` 为登录可达的消费路由 |
| 架构图谱 | ✅ | ✅ | ✅ | ✅ | ✅ | — | — | 只读可视化（平移 / 缩放 / Fit View / 折叠展开），复用组织树接口 |
| 通讯录 Excel 导出 | ✅ | ✅ | ✅ | ✅ | ✅ | — | — | write-excel-file 动态加载，串行分页批量（上限 10000），企业级样式 |

## 基础设施

| 模块 | React | Next.js | Vue | Nuxt | Svelte | 备注 |
| --- | --- | --- | --- | --- | --- | --- |
| 全站 i18n（zh-CN/en） | ✅ | ✅ | ✅ | ✅ | ✅ | React / Next / Svelte 用 i18next，Vue / Nuxt 用 vue-i18n（扁平键）；语言切换持久化 |
| 主题系统（明暗模式） | ✅ | ✅ | ✅ | ✅ | ✅ | system / light / dark 三态；React / Next 由 design-theme-store 写 `<html>` class + `data-theme`；Vue / Nuxt 用 Nuxt UI 内置 color mode；Svelte 用 mode-watcher（`.dark`） |
| 偏好设置抽屉 | ✅ | ✅ | ✅ | ✅ | ✅ | 9 项：主题色（含随机换色 + Black）/ 模式 / 色彩模式 / 动画方向 / 路由动画（9 预设）/ 速度 / 圆角 4 档 / 多标签页显隐 / 重置 |
| 多标签页 | ✅ | ✅ | ✅ | ✅ | ✅ | 标签栏 + KeepAlive（Vue：KeepAlive include；Nuxt：NuxtPage 内置 keepalive；Svelte：mount() 实例池）；拖拽排序（Vue / Nuxt 用 sortablejs 无键盘排序，已知差异）；关闭热区键盘可达、中键关闭、右键菜单 |
| DataTable 列设置 | ✅ | ✅ | ✅ | ✅ | ✅ | 可见性勾选 + 拖拽排序（`column-setting:{userId}:{routePath}` 持久化）+ 重置 FLIP 动画；10 个列表页接入 |
| 命令面板 | ✅ | ✅ | ✅ | ✅ | ✅ | React / Next 菜单按顶层分组拍平 + 拼音检索；Vue / Nuxt 保持树形 children 钻取（有意差异）；Ctrl/Cmd+K |
| 错误页（403/404/500） | ✅ | ✅ | ✅ | ✅ | ✅ | 独立全屏页，均要求登录；Vue 用 FULLSCREEN_PATHS 与 PUBLIC_PATHS 解耦 |
| 异常页菜单（/exception/*） | ✅ | ✅ | ✅ | ✅ | ✅ | 错误页 Result 风格的菜单化展示（embedded 撑满主体区），403 / 404 / 500 三页 |
| Playground 演示场（/playground/*，10 页） | ✅ | ✅ | ✅ | ✅ | ✅ | 五个前端 10 路由；Svelte 为 9 页演示 + 1 页不支持提示（`react-okr-tree`，保留菜单与路径）；含代码块 / 数字动画 / 加载动画 / 组织架构树 / 主题切换动画等演示页 |
| 路由权限守卫 | ✅ | ✅ | ✅ | ✅ | ✅ | React：KeepAlive 页面 beforeLoad；Next：proxy.ts；Vue：全局 beforeEach 三层；Nuxt：middleware/auth.global.ts；Svelte：路由守卫 + 菜单可见性联动；权威仍是 API 层鉴权 |
| 路由过渡动画 | ✅ | ✅ | ✅ | ✅ | ✅ | 9 预设 + 3 档速度 + 方向反转 + reduced-motion 降级；React 手动 startViewTransition + displayedPath 双缓冲，Next 用 `<ViewTransition>`，Vue / Nuxt / Svelte 各自 VT 编排 |
| 前端纯逻辑回归测试 | ✅ | ✅ | ✅ | ✅ | ✅ | 各端 Vitest 单测（公告消毒 / 分页 / 时区 / 工具函数等）；React ↔ Next AST 同构漂移检测接入 CI |

## 已知架构差异（非功能缺失）

| 差异项 | React | Next.js | 说明 |
| --- | --- | --- | --- |
| 路由缓存 | KeepAlive（Activity + LRU） | 不支持 | 架构限制，非 bug |
| 认证传输层 | localStorage + Bearer | httpOnly Cookie | 设计决策不同，API Contract 一致 |

***

## 统计

| 技术栈 | 已完成 | 未完成 | 完成率 |
| --- | --- | --- | --- |
| React | 30 | 0 | 100% |
| Next.js | 30 | 0 | 100% |
| Vue | 30 | 0 | 100% |
| Nuxt | 30 | 0 | 100% |
| Svelte | 30 | 0 | 100% |

> 统计口径：核心业务模块 **10** 项 + 组织中心 **8** 项 + 基础设施 **12** 项 = **30 项**；新增功能行时必须同步更新本节分母与分组计数。
> 上表不含「已知架构差异」行。Svelte 的 Playground 为 9 页演示 + 1 页不支持提示（保留 `react-okr-tree` 跳过备注），计入 30 项。
