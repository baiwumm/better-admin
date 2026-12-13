# Better Admin — UI 规范

> 本文档定义 Better Admin 的页面结构、组件行为、视觉 Token 与交互规范；`/react`（Hero UI 基准版本）是 UI Source of Truth，Vue / Next.js / Nuxt 按此规范对齐。
>
> **UI 组件库策略**：React / Next.js 采用 **Hero UI + 项目级自定义组件** 两级（Shadcn UI 已于 2026-09-22 作废，见 §18.3），Vue / Nuxt 采用 **Nuxt UI v4**（唯一组件库，详见 §18.3 与 `AGENTS.md` §21 / `nuxt-ui-guide.md`）；React / Next.js 样式变量以 **Hero UI 设计体系为主要参考**对齐，Vue / Nuxt 直接使用 Nuxt UI 默认 Design Tokens。

---

## 0. 文档目的与使用方式

- **定义规范**：为 Better Admin 各技术栈实现提供页面结构、Sidebar、Layout、主题、组件使用等方面的统一约定。
- **约束实现**：Vue、Next.js、Nuxt 版本按本规范还原 React 基准；跨技术栈保持 UI 一致性。
- 文档与 [`requirements.md`](requirements.md) 配合使用；`requirements.md` 定义业务需求，本文档定义 UI 与交互规范。

**优先级**：用户当前需求 > `requirements.md` > `AGENTS.md` > 本文档 > 现有代码 > 框架最佳实践。

---

## 1. 页面结构

### 1.1 当前路由结构（React Hero UI 基准）

> 路由详情以 [`routing.md`](routing.md) 为准；本节仅列出页面结构概览。

```text
/
├── (auth)/                  # 认证页（居中卡片布局）
│   └── sign-in              # 登录
├── 403 / 404 / 500          # 全屏错误页（顶层路由文件，无 (errors) 分组，也无 401 / 503 页）
└── _authenticated/          # 认证态布局（Sidebar + Header + Main）
    ├── index                # 控制台（Dashboard 概览页）
    ├── account              # 我的账户
    ├── my-notices           # 我的公告（登录可达）
    ├── exception/403、404、500   # 异常页（错误页的菜单化嵌入形态）
    ├── playground/          # 演示场 10 页（含 ai-kit / count-to 两个三级分组）
    ├── org/
    │   ├── depts            # 组织管理
    │   ├── posts            # 岗位管理
    │   ├── directory        # 人员通讯录
    │   ├── notices          # 公告管理
    │   ├── notices_.$noticeId # 公告详情（登录可达前缀）
    │   └── chart            # 架构图谱
    └── settings/
        ├── （无 index）      # 分组节点不建兜底页，直连 404（launch-audit #47）
        ├── users            # 用户管理
        ├── roles            # 角色管理
        ├── permissions      # 权限管理（只读）
        ├── menus            # 菜单管理
        ├── dicts            # 字典管理
        └── logs             # 日志管理
```

### 1.2 现有页面模式

| 模式 | 代表页面 | 结构特征 |
| --- | --- | --- |
| Dashboard | `/` | `Main`（欢迎横幅 + KPI 卡片行（含 sparkline）+ 主图表 / 环形图卡 + 最近动态 / 最新公告，宽屏 `max-w-7xl` 居中）；Header 右侧为 Search → 铃铛 → 全屏 → 语言 → 主题设置抽屉 |
| 列表管理 | `/settings/users`、`/settings/logs` | `Main`（页头：标题 + 描述 + 主操作按钮）+ `DataTable`（Toolbar / Table / Pagination / BulkActions）+ 页面级弹层（Drawer 表单、确认 Dialog） |
| 卡片网格 | Dashboard KPI 行、`/playground/*` 演示卡 | 页头 + 控件 + 分隔线 + 卡片网格；模板演示页 `/apps`、`/tasks` 已随 HeroUI 重构移除，无对应业务路由 |
| 左树右表 | `/org/depts`、`/org/directory` | 主体区左右分栏：组织树面板 + 列表 / 通讯录（`/exception/*` 与公告详情走全宽白名单，不套卡片内边距） |
| 认证页 | `/sign-in` | 居中 Logo + 标题 + `Card` 表单 + 页脚说明（`DEMO_MODE` 下为「管理员 / 随机用户」快捷登录按钮） |
| 错误页 | `/403` `/404` `/500` | **Result 插画风格**（`components/common/error-pages/result-page.tsx`：插画 → 标题 → 副标题 → 操作区「返回上一页 / 返回首页」），`fullscreen` 与 `embedded`（`/exception/*` 菜单形态）两种变体；文案已中文化 |
| 占位页 | — | 模板的 `ComingSoon`（`/help-center`）已移除；现存 `placeholder-page.tsx` 零引用（见 §13.1） |

### 1.3 页面结构规划

业务页面按 `requirements.md` 第 10 章规划，路由与结构如下：

| 路由 | 页面 | 模块 | 主要 UI 模式 | 状态 |
| --- | --- | --- | --- | --- |
| `/` | Dashboard | 数据统计 | Dashboard 模式（欢迎横幅 + KPI 卡片行 + 主图表 / 环形图 + 最近动态 / 最新公告） | ✅ 已实现（四端，契约 v1.11.0 → v1.12.0） |
| `/settings/users` | 用户管理 | 用户 | 列表模式（列表/搜索/分页/详情/新建/编辑/删除/状态） | ✅ 已实现 |
| `/settings/roles` | 角色管理 | 角色 | 列表模式 + 菜单授权抽屉（树形授权 + 权限位多选） | ✅ 已实现 |
| `/settings/permissions` | 权限管理 | 权限 | 只读位掩码枚举字典 | ✅ 已实现 |
| `/settings/menus` | 菜单管理 | 菜单 | 树形表格 + CRUD + add-child + 权限关联 | ✅ 已实现 |
| `/settings/dicts` | 字典管理 | 字典 | 双栏模式（字典类型列表 + 字典项 DataTable） | ✅ 已实现 |
| `/settings/logs` | 日志管理 | 日志 | 列表模式（只读）+ 字典驱动类型筛选 + 详情 Drawer | ✅ 已实现 |
| `/org/depts` | 组织管理 | 组织 | 左树右表 + 同级拖拽排序 | ✅ 已实现 |
| `/org/posts` | 岗位管理 | 组织 | 列表模式（岗位 CRUD + 在职成员穿透抽屉） | ✅ 已实现 |
| `/org/directory` | 人员通讯录 | 组织 | 左树右表 + URL Query 筛选（`?deptId=`）+ Excel 导出 | ✅ 已实现 |
| `/org/notices` | 公告管理 | 组织 | 列表模式（富文本编辑器 + 范围选择 + 已读统计） | ✅ 已实现 |
| `/org/notices/:noticeId` | 公告详情（消费端） | 组织 | 详情页（登录可达前缀，服务端可见性校验） | ✅ 已实现 |
| `/org/chart` | 组织架构图谱 | 组织 | 图谱可视化模式（只读：平移 / 缩放 / Fit View / 节点点击 / 折叠展开） | ✅ 已实现（React / Next） |
| `/my-notices` | 我的公告 | 组织 | 左列表右详情（URL `?noticeId=` 驱动） | ✅ 已实现 |
| `/account` | 我的账户 | 用户 | 卡片式多分区设置 | ✅ 已实现 |
| `/sign-in` 等 | 认证页 | 认证 | 认证模式（居中卡片布局）；`DEMO_MODE=true` 时展示「管理员 / 随机用户」快捷登录按钮（替代 GitHub / Google 占位；契约 v1.10.0 `POST /auth/demo-login`，写操作统一 403 `DEMO_READONLY` toast） | ✅ 已实现 |
| `/playground/*` | Playground 演示场 | Playground | 演示模式（`PlaygroundIntro` 信息卡 + 组件演示区，10 页含三级菜单；详见 progress.md 2026-09-14 ~ 09-16 条目） | ✅ 已实现（四端） |
| `/403` `/404` `/500` | 错误页 | 系统 | 全屏错误模式 | ✅ 已实现 |

> **UI 组件库差异说明**：React / Next.js 使用 **Hero UI** 组件（Button / Modal / Tabs 等），Vue / Nuxt 使用 **Nuxt UI** 组件（布局用 Dashboard 套件）；组件库不同，但**页面功能、布局结构、交互逻辑、数据流保持一致**。

**页面结构规范（Better Admin）**：

1. 列表类页面统一采用「页头 + DataTable + 全局 Dialogs」三段结构；页头包含标题、描述、主操作区（右对齐）。
2. 新建/编辑使用右侧 Drawer（Sheet），删除与危险操作使用确认 Dialog，禁止在表格行内内联展开复杂表单。
3. Dashboard 统一为「标题行 + Tabs + 统计卡片 + 图表 + 最近活动」结构，卡片网格与图表布局遵循 4/7 分栏。
4. 设置类页面统一使用左侧 sticky 导航 + `ContentSection` 结构，表单内容不超过 `max-w-xl`。
5. 认证页统一使用 `AuthLayout` + 居中卡片，卡片宽度 `max-w-sm`。
6. 详情展示优先使用 Drawer 或 Dialog（`max-w-lg` 或 `max-w-2xl`），不新建独立详情路由（除非需求明确）。

**组织架构图谱（阶段 4，React 端实施中——本阶段 UI 与交互基准）**：

- **定位**：只读可视化。允许画布平移、缩放、Fit View、点击节点、折叠 / 展开组织节点；禁用节点自由拖拽、连线创建 / 编辑、拖拽改变组织结构——图谱可视化引擎，不做成流程编辑器。
- **交互**：节点点击跳转通讯录统一 URL Query `/org/directory?deptId=xxx`（禁用路由 state）；第一版控件提供 Zoom Controls / Fit View / 画布平移，Minimap 不默认必备，按实际节点规模决定；不设图谱虚拟根节点（顶级组织直接作为根层），初始默认仅展开前两级，更深层级点击节点底部折叠钮展开（2026-09-17 调整）。
- **视觉**：节点卡片用项目 Design Tokens + HeroUI 组件（React / Next 端）渲染，停用组织沿用置灰；连线与画布背景提供 light / dark 两套值（对齐 §17.2）；数据加载 / 空状态对齐 §14 / §13。
- **四端一致性原则**：统一「数据模型 + 节点字段 / 状态 + 节点 / 连线视觉 + 交互规范」，实现库各端自选（React / Next → `@xyflow/react`；Vue / Nuxt → `@vue-flow/core`，届时确认维护状态），一致性靠本规范保证而非同一实现库。
- **实现约束**：`@xyflow/react` 随图谱页面懒加载（React.lazy / `next/dynamic`），默认不做 SSR；`write-excel-file` 在用户触发导出时动态 `import()`（不占通讯录页初始包体积）；d3-hierarchy 等布局库在确认布局需求前不引入；数据源复用 `GET /org/depts/tree`（无契约变更）。

---

## 2. Layout

### 2.1 现状（认证态布局层级）

```text
AdminLayout（src/layouts/admin-layout.tsx：h-dvh 双栏 flex 壳 + 权限门卫）
├── <aside>（hidden md:flex，w-64 / 折叠 w-16，width 过渡 + contain / transform-gpu）
│   └── AppSidebar（品牌 / 菜单 / 快捷链接 / 用户区，见 §3）
└── 右列（flex min-w-0 flex-1 flex-col）
    ├── AppHeader（h-16 顶栏；含移动端 Drawer 与命令面板浮层）
    ├── TagsBar（多标签页栏，偏好开关）
    └── <main>（min-h-0 flex-1 overflow-y-auto，唯一滚动容器）
        └── KeepAliveOutlet（保活实例池 + 路由 VT 编排 + 异常覆盖层 overlay）
```

- 无 `SearchProvider` / `LayoutProvider` / `SidebarProvider` / `SkipToMain` 的 Context 壳：命令面板开合用 HeroUI `useOverlayState`（状态在 `AppHeader` 内），布局侧只有 `admin-layout` 的折叠布尔量与 `design-theme-store` 的偏好。
- **不使用 container queries**（React / Next 端源码中无 `@container` / `container-type`）：DataTable 分页等组件的窄屏收敛走 Tailwind 断点与条件渲染。
- `Main`：`p-4 md:p-6`；全宽白名单 `FULL_WIDTH_ROUTES = ["/org/chart", "/my-notices", "/exception/403|404|500"]` 去内边距贴边撑满；居中限宽 `max-w-7xl` 由页面自身负责（如 Dashboard），**不存在 `Main fixed` 变体**。
- `Header`：高度 `h-16`、`px-4`、`border-b`、`shrink-0`——固定于右列顶部、不参与 `main` 滚动；**无 `fixed` / `sticky` / 滚动阴影 / `backdrop-blur` 变体**。
- 主体区异常态由 `KeepAliveOutlet` 的 `overlay` 承载（菜单加载中 / 加载失败 / 403 跳转中），保活实例池保持挂载，恢复后原页面状态不丢。
- 主题设置抽屉（`ThemeSettingsDrawer`，即旧称 ConfigDrawer）八项偏好：主题色、明暗模式（system/light/dark）、色彩模式、主题动画方向、页面切换动画、页面切换速度、圆角、显示多标签页；偏好由 `design-theme-store` 直接读写 **localStorage**（键统一 `better-admin-*` 前缀，永不过期；不使用 Cookie，也未使用 zustand `persist` 中间件）。
- 顶部进度条（bprogress）由 `src/lib/progress.ts` 状态机在路由切换与接口请求时驱动；全局 Toast 队列挂在根路由 `<Toast.Provider placement="top" />`（见 §12.1）。

### 2.2 Better Admin Layout 规范

1. 保留现有层级：`AdminLayout 双栏壳 > <aside>(侧边栏) + 右列(Header + [TagsBar] + Main)`，不改变整体骨架。
2. 默认配置固定为：侧边栏展开（`w-64`）、主题 **system**、方向 **ltr**；`ThemeSettingsDrawer`（主题设置抽屉）作为用户偏好唯一入口保留。
3. 页面内容统一放在 `main`（默认 `p-4 md:p-6`）；需要贴边撑满的页面进 `FULL_WIDTH_ROUTES` 白名单，宽屏限宽 `max-w-7xl` 由页面自身包裹。
4. `Header` 右侧操作区顺序统一为：`Search` → `NoticeBell` → `Fullscreen` → `LanguageSwitcher` → `ThemeSettingsDrawer`（从左到右）；用户信息入口在侧边栏用户区（§3.1），不放顶栏。
5. 顶栏与侧边栏不随主体内容滚动（滚动条只属于 `main`），禁止页面内自行实现 sticky/fixed 布局。

---

## 3. Sidebar

### 3.1 现状（自研 AppSidebar，由 HeroUI 原子组件拼装）

实现位置：`apps/react/src/layouts/admin-layout.tsx`（外层 `<aside>` 壳与宽度动画、折叠状态）+ `layouts/components/app-sidebar.tsx`（内容）+ `sidebar-menu.tsx` / `collapsed-menu.tsx`（两种形态的菜单树）。**不是** shadcn/ui Sidebar 的二次封装，项目中也**不存在** `SidebarProvider` / `SidebarInset` / `--sidebar-width*` 变量。

**尺寸与行为**：

| 项 | 值 |
| --- | --- |
| 桌面展开宽度 | `w-64`（16rem） |
| 桌面折叠（icon）宽度 | `w-16`（4rem） |
| `md` 以下 | 整个侧边栏不渲染（`hidden md:flex`），由顶栏按钮以 HeroUI **Drawer**（`placement="left"`，`Drawer.Dialog` 宽 `w-64`）弹出 |
| 折叠形态 | 单一布尔量两态切换（顶栏 `PanelLeftClose` / `PanelLeftOpen` 图标按钮），**无 `sidebar`/`floating`/`inset` 变体，也无 `offcanvas`/`icon`/`none` 折叠模式配置** |
| 快捷键 | 无（项目未实现 `Ctrl/Cmd + B`；`Ctrl/Cmd + K` 是命令面板） |
| 状态持久化 | **不持久化**——折叠态是 `admin-layout.tsx` 的 `useState(false)`，刷新即回到展开；全站未使用 Cookie |
| 宽度动画 | 外层 `<aside>` 承担 `transition-[width] duration-200`，内容层宽度瞬切并由外层裁剪溢出 |

**结构**：

```text
AppSidebar（w-64 / w-16，flex-col，bg-surface）
├── SidebarBrand     → Logo + 产品名（含技术栈下拉），折叠态仅图标
├── ScrollShadow     → 唯一滚动区域（上下渐隐提示溢出）
│   └── <nav>        → 加载中：SidebarMenuSkeleton / CollapsedMenuSkeleton
│                      展开态：SidebarMenu（Accordion 分组 + ListBox 子项，支持多级递归）
│                      折叠态：CollapsedMenu（叶子图标 Tooltip + 分组 hover Popover 浮出子菜单）
├── SidebarLinks     → 快捷外链（GitHub / 博客；折叠态仅图标 + Tooltip）
└── SidebarUser      → 用户区（头像 + 名称 + 邮箱 + Dropdown 菜单，自带顶部分隔线）
```

- 无 `SidebarRail`；用户区不在 `SidebarFooter` 槽位而是独立区块（React 端本就不存在 shadcn 的 slot 体系）。
- 导航数据来源：后端 `GET /api/menus`（MenuNode[]），前端 `useMenus` hook 拉取 + 权限过滤 + 合并硬编码「控制台」节点（该节点前端固定注入，接口失败时侧边栏回退为**仅「控制台」**，保证控制台入口不被菜单接口拖没）。
- 高亮规则（`findActivePath`）：递归匹配当前路径对应叶子节点及其祖先链（Header 面包屑与折叠菜单共用同一判据）。
- 折叠态下的分组项由 **Popover**（hover 浮出）展开子菜单，叶子项为 Tooltip + 直接跳转。

### 3.2 Better Admin Sidebar 规范

1. **结构**：保留 `SidebarHeader（Logo + 产品名）/ SidebarContent（导航分组）/ SidebarFooter（用户信息）` 三段结构。
2. **品牌化**：将 `TeamSwitcher` 替换为 `AppTitle`（Logo + "Better Admin"）；移除多团队切换 Demo 数据。
3. **菜单结构**（接入 RBAC 后按权限过滤）：

```text
概览
├── Dashboard          /
组织中心
├── 组织管理           /org/depts
├── 岗位管理           /org/posts
├── 人员通讯录         /org/directory
├── 公告管理           /org/notices
系统管理
├── 用户管理           /users
├── 角色管理           /roles
├── 权限管理           /permissions
├── 菜单管理           /menus
├── 字典管理           /dicts
└── 日志               /logs
```

4. 菜单项图标统一使用 lucide-react；子菜单使用 Collapsible；徽标（Badge）仅用于数字类提示，统一 `rounded-full px-1 py-0 text-xs`。
5. 导航数据继续保持单一数据源（`sidebar-data` 结构），后续接入 RBAC 后按权限过滤，不散落写死在页面里。
6. 用户区（`SidebarUser`）：头像 + 名称 + 邮箱 + Dropdown 菜单（我的账户 / 我的公告 / 个人链接子菜单（网站 / GitHub / X，无链接时整组不渲染）/ 退出登录）；退出登录用 `AlertDialog` 二次确认，确认后调 `POST /auth/logout`。
7. 侧边栏只有展开（`w-64`）与图标折叠（`w-16`）两态，折叠态**不做持久化**（刷新回到展开）；`md` 以下侧边栏整体不渲染，由顶栏按钮以 Drawer 弹出同一份内容；不提供变体 / 折叠模式配置，也不实现 `Ctrl/Cmd + B` 快捷键。

---

## 4. 主题

### 4.1 现状

- **实现**：明暗模式由 `src/stores/design-theme-store.ts`（Zustand store，非 React Context、**无 `ThemeProvider` 组件**，项目中不存在 `src/context/` 目录）统一管理：解析结果经 `applyThemeModeToDOM()` 落到 `<html>`——移除旧明暗 class、加入 `light` / `dark` class 并同步 `data-theme` 属性（行为对齐 HeroUI `applyTheme`）。
- **选项**：`system`（默认）/ `light` / `dark`；`system` 读 `matchMedia('(prefers-color-scheme: dark)')` 并监听其 `change` 实时跟随系统。
- **持久化**：localStorage 键 `better-admin-theme-mode`（无过期时间）；**项目全站未使用 Cookie**（`vite-ui-theme` 等 Cookie 方案随 shadcn-admin 模板一并移除）。
- **入口**：Header 右侧「主题设置抽屉」（`src/layouts/components/theme-settings-drawer.tsx`）内的 `ThemeModePicker`；Header **不再单独放 `ThemeSwitch` 下拉**。
- **CSS 策略**：Tailwind v4 `@custom-variant dark (&:is(.dark *))`，即 class 策略。
- **切换动画**：明暗 / 主题色切换经 View Transition 蒙版揭示动画（`src/themes/use-theme-mode-transition.ts` + `styles/theme-transition.css`，方向可在偏好设置中选择）。

### 4.2 Better Admin 主题规范

1. 保留主题模式机制（system/light/dark + class 策略 + localStorage 持久化），不更换方案。
2. 所有颜色一律通过 CSS 变量（`--background`、`--primary` 等）与 Tailwind 语义类使用，**禁止在业务代码中硬编码色值**。
3. 品牌化仅修改 `src/styles/theme.css` 中的变量值（如 `--primary`、`--chart-*`），组件代码不动。
4. `theme-color` 元信息随主题同步（保留现有行为）。

---

## 5. 颜色

### 5.1 现状（`src/styles/theme.css`，baseColor: slate，CSS Variables + oklch）

**Light：**

| Token | 值（oklch） | 说明 |
| --- | --- | --- |
| `--background` | `1 0 0` | 页面背景（白） |
| `--foreground` | `0.129 0.042 264.695` | 主文字（近黑蓝） |
| `--card` / `--card-foreground` | 同 background / foreground | 卡片 |
| `--popover` / `--popover-foreground` | 同 background / foreground | 弹层 |
| `--primary` / `--primary-foreground` | `0.208 0.042 265.755` / `0.984 0.003 247.858` | 主色（深色按钮 + 浅色文字） |
| `--secondary` / `--secondary-foreground` | `0.968 0.007 247.896` / 同 primary | 次按钮 |
| `--muted` / `--muted-foreground` | `0.968 0.007 247.896` / `0.554 0.046 257.417` | 弱化背景 / 弱化文字 |
| `--accent` / `--accent-foreground` | 同 secondary | hover 高亮 |
| `--destructive` | `0.577 0.245 27.325` | 危险（红） |
| `--border` / `--input` | `0.929 0.013 255.508` | 边框 / 输入框边框 |
| `--ring` | `0.704 0.04 256.788` | 焦点环 |
| `--chart-1..5` | `0.646 0.222 41.116` / `0.6 0.118 184.704` / `0.398 0.07 227.392` / `0.828 0.189 84.429` / `0.769 0.188 70.08` | 图表系列色 |
| `--sidebar*` | 引用 background/foreground/primary/accent/border/ring | Sidebar 语义色 |

**Dark：**

| Token | 值（oklch） | 说明 |
| --- | --- | --- |
| `--background` | `0.129 0.042 264.695` | 近黑蓝背景 |
| `--foreground` | `0.984 0.003 247.858` | 近白文字 |
| `--card` | `0.14 0.04 259.21` | 卡片比背景略亮 |
| `--primary` / `--primary-foreground` | `0.929 0.013 255.508` / 近黑 | 主色反转为浅色 |
| `--secondary` / `--muted` / `--accent` | `0.279 0.041 260.031` | 弱化背景 |
| `--destructive` | `0.704 0.191 22.216` | 危险色提亮 |
| `--border` / `--input` | `white 10%` / `white 15%` | 半透明边框 |
| `--ring` | `0.551 0.027 264.364` | 焦点环 |
| `--chart-1..5` | `0.488 0.243 264.376` / `0.696 0.17 162.48` / `0.769 0.188 70.08` / `0.627 0.265 303.9` / `0.645 0.246 16.439` | 深色图表系列色 |

**语义约定（现状）：**

- `muted` / `muted-foreground`：次要文字、描述、占位符。
- `accent` / `accent-foreground`：hover/选中背景。
- `destructive`：删除、危险操作、错误状态（表单错误边框/文字）。
- `chart-1..5`：图表系列色，图表一律使用 `fill-primary` / chart token，不硬编码颜色。

### 5.2 Better Admin 颜色规范

1. 保留 slate 中性色体系与 oklch 变量结构；品牌化阶段只调整 `--primary`、`--ring`、`--chart-*` 与 sidebar 语义色。
- 策略更新（§18.3）：样式变量 / Design Tokens 以 **Hero UI 设计体系为主要参考**，项目级自定义组件复用同一套项目级变量，不单独维护独立视觉体系；上表数值为现状记录，按 Hero UI 基准校正。
2. 主色需满足对比度：浅色模式下主按钮文字对比度 ≥ 4.5:1；Dark 模式沿用「主色反转」策略。
3. 状态色映射（业务统一）：
   - 正常/启用/成功 → `primary` 或 `chart-2`（绿）Badge
   - 停用/禁用/失败 → `muted` / `destructive`
   - 处理中/待处理 → `secondary` / outline
4. 禁止直接使用 Tailwind 色板类（如 `text-gray-500`、`bg-blue-50`）表达语义；一律走语义 token。

---

## 6. 字体

### 6.1 现状

- 主字体 **Maple Mono CN**（OFL-1.1，v7.9）**自托管子集**：`@font-face` 声明于 `src/styles/fonts.css`（仅 regular / weight 400 一档，`font-display: swap`，`unicode-range` 覆盖 GB2312 常用汉字 + ASCII + 常用标点，子集外字符自然回退系统字体），字体文件为 `public/fonts/maple-mono-cn-regular.woff2`；`index.html` 启动页内联同一 `font-family`，避免 FOUC。
- 全局字体栈由 `src/styles/globals.css` 的 `--font-sans: 'Maple Mono CN', system-ui, Avenir, Helvetica, Arial, sans-serif` 提供（即 Tailwind v4 的 `font-sans` 语义）。
- **无 Google Fonts 外链、无 Inter / Manrope、无字体切换能力**：模板时代的 `src/config/fonts.ts` + `FontProvider` + `<html>` 字体 class + Cookie `font` 方案已随 HeroUI 重构整体移除（`src/config/` 目录已不存在；全站不使用 Cookie）。
- 「主题设置抽屉」当前八项偏好（主题色 / 明暗模式 / 色彩模式 / 主题动画方向 / 页面切换动画 / 页面切换速度 / 圆角 / 显示多标签页）中**不含字体项**。
- 字号习惯：页面标题 `text-2xl font-bold tracking-tight`（设置页 `md:text-3xl`）；CardTitle `font-semibold`；正文 `text-sm`；辅助文字 `text-xs`。

### 6.2 Better Admin 字体规范

1. 默认字体 **Maple Mono CN**（全局主字体，自托管子集，OFL-1.1）；正文与 UI 统一使用；**不做字体切换**（早期规划的「可选 Inter / Manrope / system + `/settings/appearance` 切换」从未实现，该路由不存在，现状见 §6.1）。
2. 字号阶梯固定：页面标题 `text-2xl font-bold tracking-tight`（可选 `md:text-3xl`）→ 区块标题 `text-lg font-medium/semibold` → 正文 `text-sm` → 辅助 `text-xs` → 表单标签 `text-sm font-medium`。
3. 如将来要恢复字体切换能力，必须四端同步落地并提供与 Maple Mono 同口径的**自托管子集资产**（禁止重新引入 Google Fonts 外链），同时把该项并入「主题设置抽屉」的偏好清单。
4. 中文回退由字体栈承担（`system-ui, Avenir, Helvetica, Arial, sans-serif`，见 §6.1），不在业务代码中另写 `font-family`。

---

## 7. 间距

### 7.1 现状（Tailwind v4 默认 spacing，基准 `0.25rem`）

| 场景 | 实际值 |
| --- | --- |
| 页面主体内边距 | `Main px-4 py-6` |
| Header | `h-16`，内容 `p-4`（`sm:gap-4`） |
| 卡片 | `py-6`，Header/Content/Footer `px-6`，内部 `gap-6` |
| 页头与内容 | 页头下 `space-y-2` / `mb-2`；内容区 `gap-4 sm:gap-6` |
| 表单字段 | `FormItem gap-2`；表单整体 `space-y-6` |
| 表格行 | `TableCell p-2`，`TableHead h-10 px-2` |
| Dialog | `p-6`，内部 `gap-4` |
| Sheet | 头部/底部 `p-4`，表单区 `px-4 space-y-6` |
| 工具条按钮 | 高度 `h-8`，搜索框 `w-37.5 lg:w-62.5` |
| 容器限宽 | `container` 工具类 `padding-inline: 2rem`；内容 `max-w-7xl` |

### 7.2 Better Admin 间距规范

1. 统一使用 Tailwind 默认 spacing 刻度，不引入自定义间距变量；常用刻度：`1`、`1.5`、`2`、`4`、`6`、`8`、`12`。
2. 页面级间距固定：`Main px-4 py-6`；内容区纵向 `gap-4`（宽屏 `gap-6`）。
3. 卡片级：卡片内 `px-6 / py-6`，卡片间 `gap-4`。
4. 表单级：字段间 `space-y-6`（Drawer）/ `gap-4`（网格表单），字段内 `gap-2`。
5. 表格级：行内 `p-2`、表头 `h-10`，工具条按钮 `h-8`。
6. 所有间距通过 class 表达，禁止魔法数字内联样式。

---

## 8. 圆角

### 8.1 现状（HeroUI v3 派生刻度，基准 `--radius: 0.5rem` = 8px）

React / Next 端**不存在** shadcn 时代的 `--radius-sm/md/lg/xl` 变量表：圆角完全由 **HeroUI 主题提供**，项目只在 `:root` 定义两个基准变量（`apps/react/src/styles/globals.css`、`apps/next/src/styles/globals.css`）。

| 变量 | 默认值 | 作用 |
| --- | --- | --- |
| `--radius` | `0.5rem`（8px） | 整条刻度的基准，HeroUI 组件按 `calc(var(--radius) * N)` 派生 |
| `--field-radius` | `0.75rem`（12px） | 表单控件专用基准 |

HeroUI v3.2.6 派生的令牌（取证：`node_modules/@heroui/styles/dist/heroui.min.css`）为 `--radius-xs = ×0.25`、`--radius-xl = ×1.5`、`--radius-2xl = ×2`、`--radius-3xl = ×3`、`--radius-4xl = ×4`，**没有** `--radius-sm / --radius-md / --radius-lg` 这三个 shadcn 命名。

默认档（`--radius = 8px`）实测组件圆角：

| 值 | 计算式 | 使用组件 |
| --- | --- | --- |
| **24px** | `min(32px, var(--radius-3xl))` | Card、Modal / AlertDialog、Popover、Dropdown 与 Select 弹层、Alert、Accordion 面板、Toast |
| 24px | `calc(var(--radius) * 3)` | Button、Tabs 标签与指示器、分页按钮、日历单元格 |
| 20px | `calc(var(--radius) * 2.5)` | Table 外层容器（primary）、Tabs 列表容器 |
| 16px | `calc(var(--radius) * 2)` | Chip、Table 表体容器、菜单 / 列表项 |
| **12px** | `var(--field-radius)` | 全部表单控件（Input / Textarea / Select 触发器 / 日期字段 / 输入组 / OTP） |
| 12px | `min(32px, var(--radius-xl))` | Tooltip |

- **卡片与弹层为 24px**：Dashboard 骨架即用 `rounded-3xl`（同 24px）与 HeroUI Card 对齐，避免加载态与内容态圆角跳变（见 `docs/progress.md` 2026-09-19 条目）。
- 32px 上限：`min(32px, …)` 使最大档下的卡片 / 弹层被截为 32px，不会无限放大。
- `rounded-full` 的圆形件（头像 / Switch 手柄等）不走该刻度，不受档位影响（属预期行为）。

**圆角档位（用户偏好）**：整条刻度靠覆盖基准变量整体缩放，实现见 `apps/react/src/styles/radius.css`（Next 端同名文件同构）。

| 档位 | `html[data-radius]` | `--radius` | `--field-radius` | 卡片实际值 |
| --- | --- | --- | --- | --- |
| 直角 | `none` | `0rem` | `0rem` | 0 |
| 小圆角 | `small` | `0.25rem`（4px） | `0.375rem`（6px） | 12px |
| 中圆角（默认） | 不写属性（沿用 `:root`） | `0.5rem`（8px） | `0.75rem`（12px） | 24px |
| 大圆角 | `large` | `0.75rem`（12px） | `1.125rem`（18px） | 32px（被 `min(32px, …)` 截断） |

档位由「主题设置抽屉」的 `RadiusPicker` 选择，持久化在 localStorage 键 `better-admin-radius`（档位表 `src/themes/radius.ts`；默认档不落存储）。

### 8.2 Better Admin 圆角规范

1. 基准固定为 `--radius: 0.5rem` + `--field-radius: 0.75rem`，整站圆角一律走 HeroUI 派生刻度；**禁止**在业务代码写死 px 圆角，也禁止另建一套独立的 `--radius-sm/md/lg` 变量表与 HeroUI 并行（`AGENTS.md` §7.3）。
2. 组件圆角绑定关系由 HeroUI 主题决定：卡片 / 弹层 24px（`--radius-3xl`，上限 32px）、表单控件 12px（`--field-radius`）、按钮 24px；自建区块需要与卡片同圆角时用 `rounded-3xl`。
3. 圆角的整体缩放只能通过 `html[data-radius]` 覆盖基准变量实现（四档见 §8.1），禁止逐组件覆写 `border-radius`。
4. 图表：当前 Dashboard 为面积图 + 环形图，**无柱状条**；若后续引入柱状图，柱端圆角统一 `radius: [4, 4, 0, 0]`。
5. 新增组件必须从这套刻度取值，禁止使用任意圆角值。
6. **适用范围**：本节刻度只约束 React / Next（HeroUI）端。Vue / Nuxt 端按 `AGENTS.md` §21 走 Nuxt UI 自带的 `--ui-radius` 派生体系（同名四档偏好经 `<html style="--ui-radius">` 覆盖实现，见 `apps/vue/src/themes/radius.ts`），**不要求与 React 端数值一致**，只对齐「同一档位 → 全站圆角整体缩放」的行为。

---

## 9. 表格（DataTable）

### 9.1 现状（TanStack Table v9 + HeroUI `Table` 的自研 DataTable）

**组成**（`src/components/common/data-table/`）：`DataTableToolbar` / `DataTableFilterSelect` / `DataTableSearchReset` / `DataTableViewOptions` / `DataTableBulkActions` / `DataTablePagination` / `DataTableSelectAll` + `DataTableSelectRow` / 主体 `data-table.tsx`（+ `table-types.ts`、`use-flip-reorder.ts`）。**表头与排序列头不自建**，直接用 HeroUI 的 `Table` / `Table.SortableColumnHeader`（无 shadcn `DataTableColumnHeader`，也没有 `DataTableFacetedFilter`）。

| 能力 | 实现要点 |
| --- | --- |
| 搜索 | Toolbar 搜索框（`h-8`），支持全局过滤或指定列过滤 |
| 筛选 | `DataTableFilterSelect`（列过滤下拉，选项 + 图标） |
| 重置 | `DataTableSearchReset`（有筛选条件时显示重置按钮） |
| 列设置 | `DataTableViewOptions`：可见性勾选 + 拖拽排序 + 重置（FLIP 动画），持久化到 localStorage，key 规则 `column-setting:{userId}:{routePath}`（不含查询参数） |
| 排序 | 列头排序（升/降）由 HeroUI `Table.SortableColumnHeader` 承载，列定义 `meta` 控制对齐与样式 |
| 行选择 | Checkbox 多选 + `DataTableBulkActions`（底部浮动批量操作条） |
| 分页 | 页大小 Select（`PAGE_SIZE_OPTIONS = 10/20/30/40/50`）+ 页码按钮（最多 5 个，省略号折叠）+ 首/末页（窄容器隐藏）+ 响应式换行 |
| 列表状态 | **不入 URL**：由 Zustand 列表 store（`hooks/create-list-store.ts`）+ `hooks/use-list-query.ts` 驱动服务端分页，queryKey 含全部条件字段与 `epoch`（条件变更即换新 key，配合 `keepPreviousData` 防闪回）；项目中从未存在 `useTableUrlState`，分页 / 筛选不提供可分享的 URL 状态 |
| 三态 | 空态 `EmptyContent`、错误态 `ErrorContent` + 重试（`onRetry`）、首屏 6 行骨架（详见 §13 / §14） |
| 视觉 | 由 HeroUI `Table` 主题提供：外层容器 `min(32px, calc(var(--radius) * 2.5))`（默认档 20px）、表体容器 `--radius-2xl`（16px）；表头高度、单元格内边距、行 hover / 选中态均由主题类控制，业务侧不覆写（见 §8.1） |

### 9.2 Better Admin 表格规范

1. 所有列表页统一使用现有 `DataTable` 组合，禁止页面内另写表格样式。
2. 列表状态（搜索 / 筛选 / 排序 / 分页）统一由 Zustand 列表 store 管理并驱动服务端分页，**不同步到 URL**（现状见 §9.1「列表状态」行；早期规划的 `useTableUrlState` 模式从未实现）。
3. 列定义规范：
   - 第一列（如可多选）为 Checkbox 选择列；
   - 行操作列固定在末尾，使用 `DropdownMenu`（查看/编辑/删除），删除项红色 `destructive`；
   - 状态字段使用 Badge（`rounded-full`）表达语义色；
   - 长文本列支持 `line-clamp`，避免破坏行高。
4. 表格容器的圆角与边框一律交由 HeroUI `Table` 主题提供（默认档外层 20px / 表体 16px，见 §8.1），禁止页面自行套 `rounded-md border` 等类覆盖主题。
5. 空态文案不得直接写 `No results.`，统一走 Empty State 组件（见 §13）。
6. 分页默认 `pageSize 10`，可选 10/20/30/40/50。
7. **搜索/重置按钮权限位门控**（`DataTableSearchReset` 内置）：搜索按钮消费
   `SEARCH` 位、重置按钮消费 `RESET` 位，两位均缺失时整组不渲染；`RESET`
   为纯前端清筛选动作，按 v1.3 约定仅控制显隐、不挂后端守卫。
8. **列设置持久化 key 格式**：`buildColumnSettingKey(userId, <真实路由全路径>)`，
   路径一律使用完整路由（如 `/settings/roles`、`/settings/logs`），禁止短路径
   （`/roles`）——历史短路径 key 已统一迁移，新增页面遵循全路径口径。

---

## 10. 表单

### 10.1 现状（react-hook-form + zod + @hookform/resolvers）

> ⚠️ 2026-09-22 按实现重写：原小节列的是 shadcn/ui `Form` 原语（`FormProvider` / `FormField` /
> `FormItem` / `FormLabel` / `FormControl` / `FormMessage`、控件高度 `h-9`、`dark:bg-input/30`、错误色
> `text-destructive`），**两端代码里这些组件与类名一个都不存在**（`FormProvider|FormField|FormItem|FormMessage`
> 在 `apps/react/src` 下零命中）。真实形态见下。

- **绑定方式**：react-hook-form 的 `useForm` + **`Controller`** 逐个包裹 Hero UI 字段组件，`zodResolver(schema)` 做校验；**没有** shadcn 的 `Form` 上下文包装层，也不从 schema 生成表单结构。
- **字段组件**（均为 `@heroui/react`）：文本用 `TextField` + `Input`；带前后缀 / 清除的用 `InputGroup` + `Input`；下拉用 `Select` + `ListBox` + `ListBoxItem`；开关用 `Switch`；标签用 `Label`；复合场景有项目自建 `PasswordField`、`DeptTreeSelect`、`UserTagInput` 等。
- **错误提示**：读 `fieldState.error?.message`，渲染为字段下方一行 `text-danger` 文案（Hero UI 语义色），不是 shadcn 的 `FormMessage`。
- **表单承载**：新建 / 编辑统一放 `Modal`（Hero UI），删除走 `AlertDialog`（ConfirmDialog），复杂大表单用 `Drawer`；开合状态一律 `useOverlayState()`（`AGENTS.md` §7.2）。
- **提交**：底部右侧主按钮 `type="submit"`，取消为 `variant="outline"` 在其左；服务端错误经 `api-client` 统一映射后走 Toast + 字段级错误。
- **日期**：Hero UI `DatePicker` / `Calendar`，值以 `@internationalized/date` 的 `parseDate` 转换。

### 10.2 Better Admin 表单规范

1. 表单统一 react-hook-form + zod schema（`z.object`），`zodResolver` 校验；类型从 schema 推导（`z.infer`）。
2. 字段布局：单列表单 `space-y-6`；多字段行内网格 `grid gap-4`（如 `sm:grid-cols-2`）。
3. 表单承载规则：新建/编辑 → Drawer；删除 → ConfirmDialog；批量导入 → Dialog；设置页 → 内联表单（`ContentSection` + `max-w-xl`）。
4. 必填标记：label 不加 `*`，通过校验提示表达（沿用模板既有行为，非某组件库特性），如业务要求可在 Label 追加。
5. 提交按钮：Drawer/Dialog 底部右侧（`justify-end`），取消按钮为 `outline` 在左；提交中禁用并显示加载态（§15）。
6. 错误提示统一显示在字段下方（`FormMessage`），服务端错误走 Toast + 字段级错误映射。
7. 手机端输入 `font-size: 16px` 防缩放行为保留（`index.css` 已内置）。

---

## 11. Dialog / Drawer

### 11.1 现状

**Dialog（Radix）**：

- Overlay：`bg-black/50`，fade 动画。
- Content：屏幕居中（`top-50% left-50% translate`），`w-full max-w-[calc(100%-2rem)] sm:max-w-lg`，`rounded-lg border bg-background p-6 shadow-lg`，`zoom-in-95` 进入动画；右上角关闭按钮。
- 结构：`DialogHeader`（`text-center sm:text-start`，Title `text-lg font-semibold`，Description `text-sm text-muted-foreground`）+ `DialogFooter`（`flex-col-reverse sm:flex-row sm:justify-end`）。
- 确认框：`ConfirmDialog`（`max-w-md`），危险操作 `destructive`（标题 + 描述 + 取消/确认）。

**Drawer（Sheet）**：

- 右侧滑出（`w-3/4 sm:max-w-sm`，移动端近全宽），`slide-in-from-end` 动画，`shadow-lg`。
- 结构：`SheetHeader text-start` + 内容区（`flex-1 overflow-y-auto`）+ `SheetFooter`。

**管理范式**：

- 每个列表页一个 `XxxProvider`（Context），`useDialogState` 管理 `open: 'add' | 'edit' | 'delete' | null` + `currentRow`；`XxxDialogs` 集中渲染所有弹层。

### 11.2 Better Admin Dialog/Drawer 规范

1. 弹层统一通过页面级 `Provider + Dialogs` 模式管理，禁止页面内散落多个弹层状态。
2. Dialog 尺寸约定：确认框 `max-w-md`；详情 `max-w-lg`；复杂详情 `max-w-2xl`；Drawer 默认 `sm:max-w-sm`，复杂表单可 `sm:max-w-lg`。
3. 删除/不可逆操作必须使用 `ConfirmDialog`（destructive），确认文案明确对象（如「删除用户 xxx？」），描述说明不可恢复。
4. 关闭行为：Esc / 遮罩点击 / 右上角关闭按钮；关闭后清理表单状态与 `currentRow`。
5. 动画与结构沿用现有实现，不引入新的弹层方案。

---

## 12. Toast

### 12.1 现状（HeroUI `Toast`，非 sonner）

- **实现**：`@heroui/react` 的 `Toast` 组件 + 命令式 `toast` 单例（`toast.success` / `toast.danger` / `toast.warning`…，**没有 sonner**，项目 `package.json` 无该依赖）。全局队列挂载在根路由 `src/routes/__root.tsx` 的 `<Toast.Provider placement="top" />`（**顶部居中**）。
- **动画编排**：HeroUI toast 默认把每次队列增删包进根级 View Transition，会与路由 / 主题 VT 抢占并在亮色下产生整页鬼影——`src/provider.tsx` 启动时覆写底层 stately 队列的 `wrapUpdate` 为直通以禁用 VT，`src/lib/toast-animation.ts` 再给队列 `close` 打补丁补上纯 CSS 进出场动画（退场延迟 ~180ms 后真正移除）。机制结论见 `docs/mechanisms.md`。
- **错误链路**：**不存在 QueryClient 全局 `onError` toast**（`src/lib/query-client.ts` 只配 `retry: 1` / `staleTime: 60_000` / `refetchOnWindowFocus: false`）。401 由 `src/lib/api-client.ts` 处理：自动 `POST /auth/refresh` 并用新 token 重试原请求一次（并发去重），refresh 失败即清空本地会话并跳转登录页；业务错误码在 api-client 拦截器层统一本地化 `message`，由各页面既有的错误 toast 呈现（避免重复弹窗）。500 / 未捕获渲染错误跳独立 `/500` 页（见 §15）。

### 12.2 Better Admin Toast 规范

1. Toast 仅用于操作反馈与服务端错误，位置固定顶部居中（`placement="top"`）。
2. 语义：成功操作 `toast.success`；失败 / 错误 `toast.danger`（HeroUI 命名，非 `toast.error`）；异步请求进行中 `toast.loading` + 完成后更新。
3. 表单字段级错误不进 Toast，显示在字段下方；全局 / 非字段错误走 Toast。
4. 错误文案：401 走「刷新 → 失败回登录页」链路（不弹全局 toast），403 / 业务错误优先展示后端本地化后的 `message`，服务端 500 跳 `/500` 页。

---

## 13. Empty State

### 13.1 现状（已有统一 EmptyContent / ErrorContent 组件）

- **统一空态组件** `EmptyContent`（`src/components/common/empty-content/empty-content.tsx`）：居中「图标（默认 lucide `Inbox`，`size-10`）+ 主文案 + 可选说明 + 可选操作区」，props 全部可选，不传即表格默认空数据样式（主文案取 i18n 键 `common.datatable.empty`）。
- **统一错误态组件** `ErrorContent`（`src/components/common/error-content/error-content.tsx`）：与 `EmptyContent` 同构、语义独立，图标默认 lucide `TriangleAlert`（danger 色），带操作区（如「重试」）。
- **`DataTable` 三态内置**（`src/components/common/data-table/data-table.tsx`）：`isError` → `ErrorContent` + `onRetry` 重试按钮（并强制清空行以压掉 refetch 失败时残留的旧数据）；首屏 `isLoading && rows.length === 0` → 骨架行；其余空数据 → `EmptyContent`（页面可经 `emptyState` 覆写）。
- 旧的 `ComingSoon` / `Telescope` 全屏占位组件已不存在；`src/components/common/placeholder-page.tsx` 仍留在仓库但**全项目零引用**（`/settings` 兜底口径另行处置，见 `docs/launch-audit.md` #47）。

### 13.2 Better Admin Empty State 规范

1. 统一使用 `EmptyContent`（图标 + 主文案 + 说明 + 可选操作按钮，居中布局）；表格 / 弹窗 / 区块空数据一律不各自手写文案。
2. 表格空态：筛选无结果 → 图标 `SearchX` + 「未找到匹配结果」+ Reset 按钮；列表无数据 → 图标 `Inbox` + 「暂无数据」+ 新建按钮（有权限时）。
3. 页面占位（未开发模块）：原 `ComingSoon` 组件已随模板移除，如需占位统一走 `EmptyContent` 的图标 + 文案 + 操作结构，文案统一「该页面尚未开发」。
4. **空/错误/加载三态互斥约定**（`EmptyContent` / `ErrorContent` / 骨架或遮罩）：
   - 空态（`EmptyContent`，Inbox 图标）：请求成功但无数据；
   - 错误态（`ErrorContent`，TriangleAlert 图标）：请求失败——列表页必须接
     `isError` + 重试按钮（`refetch`），不得把错误渲染成空态；
   - 加载态：首屏用骨架/遮罩（见 §14.2），有数据的 refetch 用半透明遮罩保留旧数据；
   - 同一区域同一时刻只呈现一种状态；操作按钮与状态匹配（空态给「新建」、
     错误态给「重试」）。

---

## 14. Loading

### 14.1 现状

- `Skeleton`：**HeroUI（`@heroui/react`）组件**，非 shadcn/ui 的 `animate-pulse rounded-md bg-accent` 壳；与卡片同圆角时使用 `rounded-3xl`（默认档 24px，见 §8）。
- 路由级：bprogress 顶部进度条（`@bprogress/react` + `src/lib/progress.ts` 状态机，由 api-client 与 `hooks/use-route-progress.ts` 共同驱动）。
- 数据级：TanStack Query 全局配置**三端统一、不区分环境**（`src/lib/query-client.ts`：`retry: 1`、`staleTime: 60_000`、`refetchOnWindowFocus: false`）；无全局 `onError` toast（错误链路见 §12.1）。
- **页面级骨架已全面落地**（早期「Demo 静态数据、无骨架实例」的状态已失效）：`DataTable` 首屏内置 6 行骨架（`SKELETON_ROWS = 6`，`isLoading && rows.length === 0` 时）；Dashboard 有整页 `DashboardSkeleton`（横幅 + KPI + 图表等高占位）；侧边栏菜单加载态有 `SidebarMenuSkeleton` / `CollapsedMenuSkeleton`；账户页 / 字典 / 组织 / 公告等页面各自使用 `Skeleton` 区块。

### 14.2 Better Admin Loading 规范

1. 列表页加载：表格区域显示骨架（表头 + 6 行 `Skeleton`，`DataTable` 内置，React / Next / Vue / Nuxt 四端一致；有数据时的 refetch 仍用 Spinner 遮罩保留旧数据）。
2. Dashboard 加载：统计卡片与图表区域分别显示骨架卡片。
3. 按钮加载：提交/保存中显示 spinner（lucide `LoaderCircle` 旋转）+ 禁用，文案保持动作含义。
4. 路由切换保留顶部进度条；`refetchOnWindowFocus` 全站关闭（窗口聚焦不自动重拉，见 §14.1）。
5. 加载态与空态、错误态互斥：同一区域只呈现一种状态。

---

## 15. Error State

### 15.1 现状

- 全屏错误页：401/403/404/500/503，结构为 `h-svh` 居中，`text-[7rem] font-bold` 数字 + `font-medium` 标题 + `text-muted-foreground` 描述 + `mt-6 flex gap-4` 两个按钮（`Go Back` outline / `Back to Home` default）。
- 根路由 `notFoundComponent: NotFoundError`、`errorComponent: GeneralError`。
- 业务错误：`handleServerError` + QueryCache/mutation onError 全局处理（见 §12）。

### 15.2 Better Admin Error State 规范

1. 保留全屏错误页与根路由兜底；错误页文案已中文化。
2. 路由/权限错误：401 → 跳转登录（带 redirect）；403 → 提示无权限并跳转错误页；服务端 500 → Toast + `/500` 页。
3. 区块级错误（如表内加载失败）：使用 `Alert destructive` + 重试按钮，不跳全屏。
4. 所有错误场景必须有用户可执行的下一步（返回 / 重试 / 回首页）。

---

## 16. Responsive

### 16.1 现状

- 断点：Tailwind 默认 `sm 640 / md 768 / lg 1024 / xl 1280 / 2xl 1536`；容器断点 `@2xl/content`、`@3xl/content`、`@7xl/content`（container queries）。
- Sidebar：桌面固定，`md` 以下变 Sheet 抽屉（`18rem`），触发按钮移动端放大（`max-md:scale-125`）。
- Header：`p-4 sm:gap-4`；`TopNav` 桌面 `lg:flex`，窄屏收敛为 Dropdown。
- Dashboard 卡片：`grid gap-4 sm:grid-cols-2 lg:grid-cols-4`；图表区 `lg:grid-cols-7`（4 + 3）。
- 设置页：`lg:flex-row`，左侧导航 `lg:w-1/5` sticky。
- DataTable：容器 `overflow-x-auto`；分页窄容器 `flex-col-reverse`；「每页行数」窄屏隐藏文字；首/末页按钮窄容器隐藏。
- 移动端输入 `font-size: 16px` 防 iOS 聚焦缩放（`index.css` 内置）。
- 移动端 Toolbar 下移（`max-sm:has-[div[role="toolbar"]]:mb-16`）避免遮挡。

### 16.2 Better Admin Responsive 规范

1. 移动优先：页面主体 `px-4`，内容列默认单列，`sm/lg` 逐级升列。
2. 列表页必须支持横向滚动（表格容器 `overflow-x-auto`），不压缩列宽。
3. 操作按钮在窄屏只保留图标或收敛进 Dropdown，禁止横向溢出。
4. 图表统一 `ResponsiveContainer` 自适应，不固定像素宽。
5. 触摸目标 ≥ 32px（icon 按钮 `size-8/9` 满足），焦点可见。
6. 断点仅使用 Tailwind 默认值，不新增自定义断点。

---

## 17. Dark Mode

### 17.1 现状

- class 策略：`<html class="light|dark">` + `@custom-variant dark`。
- Token 对比（关键差异）：
  - 背景：白 → 近黑蓝（`0.129` 亮度）；
  - 卡片：纯白 → `0.14`（比背景略亮）；
  - 主色：深色 → 反转为浅色（近白），按钮在暗色下「反白」；
  - 边框：实色 → `white/10%`、输入框 `white/15%`；
  - 图表：整体提亮以提高可读性。
- 联动：`ThemeSwitch`、`ThemeSettingsDrawer`、`Toaster`、`theme-color` 元信息全部跟随主题。
- 移动端焦点缩放防护在两种主题下一致。

### 17.2 Better Admin Dark Mode 规范

1. 所有新增颜色必须同时提供 light/dark 两个 token，禁止只在浅色下测试。
2. 品牌色定制后同步验证 Dark 对比度（尤其 primary 按钮文字与背景）。
3. 图表色使用 `--chart-1..5`（两套值已定义），业务图表不写死颜色。
4. 图片资源提供 light/dark 两版（favicon 已有先例），必要时用 `dark:` 变体。
5. Dark 模式为完整一等公民，验收标准与浅色一致。

---

## 18. 组件使用原则

### 18.1 技术栈（`/react`）

| 类别 | 选型 |
| --- | --- |
| UI | React 19 + TypeScript（strict）+ Vite + Tailwind CSS v4 |
| 组件 | **Hero UI（`@heroui/react` 3.2.6）** + 项目级自定义组件（**无 shadcn/ui、无 Radix 原语**；2026-09-22 作废该层级，见 §18.3）
| 路由 | TanStack Router（文件式 `src/routes/`） |
| 数据请求 | TanStack Query + fetch 封装（`src/lib/api-client.ts`） |
| 表格 | TanStack Table + 自研 DataTable 封装 |
| 表单 | react-hook-form + zod + @hookform/resolvers |
| 状态 | Zustand（`src/stores/*`：auth / design-theme / language / tabs / dict / displayed-path）+ Context（`src/provider.tsx` 的 i18next 与 HeroUI `I18nProvider`、`components/common/progress-provider`）+ 页面级 Provider |
| 图表 | Recharts |
| 图标 | lucide-react（品牌图标为仓库内联 SVG path，见 `src/lib/brand-icons.tsx`；**未引入** Radix Icons / Simple Icons 依赖） |
| Toast | HeroUI `Toast`（命令式 `toast` 单例 + 根路由 `<Toast.Provider placement="top" />`，详见 §12.1；**无 sonner**） |
| 工具 | `cn()`（由 `@heroui/react` 导出，项目未安装 clsx / tailwind-merge）、`@` 别名指向 `src/` |

### 18.2 Better Admin 组件使用原则

1. **组件优先级**：Hero UI 内置组件 → 项目级自定义组件（两级，见 §18.3；Shadcn UI 层级已于 2026-09-22 作废）；组件只从声明库（`@heroui/react` / `@/components/common/*` / `@/components/business/*` / `@/layouts/components/*`）引入，禁止深路径引第三方内部实现。
2. **不重复造轮子**：已有 DataTable、ConfirmDialog、ThemeSettingsDrawer、Header/Main 等组合组件，业务页面优先组合复用。
3. **图标统一 lucide-react**；不引入其他图标库。
4. **样式统一 Tailwind + 语义 token**：不用内联 style 表达布局/颜色；`cn()` 用于条件合并。
5. **状态分层**：服务端数据 → TanStack Query；全局 UI 状态 → Zustand；页面内弹层 → Provider + useDialogState；路由态 → URL search params。
6. **类型纪律**：业务模型定义 TS interface/type（`features/*/data/schema.ts`），严格模式，禁 `any`；API 响应类型与 Contract 对齐。
7. **依赖纪律**：不因简单功能新增依赖；优先现有能力（AGENTS.md 第 18 节）。
8. **目录纪律**：组件按 `components/ui/`（基础）、`components/common/`（通用）、`components/business/`（业务）三层组织；路由保持 TanStack Router 文件式；布局组件保留在 `layouts/components/`。
9. **无障碍**：交互元素带 `aria-label`/`sr-only` 文本；弹层标题/描述齐全；键盘可操作。
10. **Demo 清理原则**：移除官方演示数据/页面（Clerk 路由、Tasks/Chats/Apps 演示），替换为 Better Admin 业务占位或真实模块，不影响整体骨架。

---

## 18.3 UI 组件库策略（React / Next.js：Hero UI + 项目级自定义组件）

> 本小节为项目级 UI 组件库核心规则的**细则单源**（策略级见 `AGENTS.md` §7.2；`requirements.md` §7.3 与本文一致），React / Next.js 必须遵循；Vue / Nuxt 采用 **Nuxt UI v4**（规则见 `AGENTS.md` §21 与 `nuxt-ui-guide.md`）；Svelte（规划中）采用 **shadcn-svelte**（规则见 `AGENTS.md` §22 与 `shadcn-svelte-guide.md`）。
>
> ⚠️ **Shadcn UI 已从本策略中移除（2026-09-22 用户拍板作废，见 `docs/launch-audit.md` #18）**：历史上本文与 `AGENTS.md` §7.2 / `requirements.md` 都写着「Hero UI 为主 + **Shadcn UI 补充**」并给出三级优先级，但两端**从未引入过 Shadcn**——`apps/react` 与 `apps/next` 的 `package.json` 里没有任何 shadcn / radix / cmdk / sonner 依赖，也不存在 `src/components/ui/` 目录（Hero UI 模板初始即无）。原「补充」列里点名的 Command / Sidebar / Form / Dialog / Toast 实为**项目自建组件或 Hero UI 组件**（见下表）。保留该层级只会持续误导选型，故正式作废：React / Next.js 只有两级。

**组件选择规则（React / Next.js，两级）**：

1. 先检查项目现有组件（`components/common/`、`components/business/`、`layouts/components/`、`features/`），不重复创建已存在组件。
2. Hero UI 已提供且满足需求的组件（Button / Input / Textarea / Select / Autocomplete / Dropdown / Modal / Drawer / Tabs / Card / Tooltip / Popover / Avatar / Badge / Chip / Switch / Checkbox / Radio / Progress / Spinner / Pagination / Navbar / DatePicker / Calendar / Table 等）**必须优先使用**。
3. Hero UI 没有对应组件、或不适合当前场景 → **项目级自定义组件**（基于 Hero UI 原子组件拼装，遵循现有 Design Tokens，并在代码注释说明为何不用 Hero UI；禁止随意新增颜色 / 圆角 / 阴影 / 字体 / 间距）。

**组件优先级（React / Next.js）**：

```text
Hero UI 内置组件
  ↓  没有对应组件 / 不适合当前场景（须在注释中说明原因）
项目级自定义组件（基于 Hero UI 原子组件拼装）
```

**禁止事项**：

- 禁止引入 Shadcn UI / radix / cmdk / sonner 等作为「补充层」组件库（2026-09-22 起为硬性规则；**仅约束 React / Next.js**，Svelte 端的 shadcn-svelte 见 `AGENTS.md` §22）；确有需要引入第三方 UI 能力时，先按 `AGENTS` §15 做依赖评审并同步修订本节。
- 禁止同一种基础组件在不同页面既用 Hero UI 又用另建的一套（视觉必须同源）。
- 禁止未经确认进行大规模 UI 重构 / 一次性迁移；业务能力优先于组件库替换。
- 浮层开合状态的 `useOverlayState` 硬规则见 `AGENTS.md` §7.2（编码级规则，单点维护在 AGENTS）。

**选型对照（按实际实现核对，2026-09-22 重写）**：

| 能力 | 实际实现 | 说明 |
| --- | --- | --- |
| Button / Input / Textarea / Select / Dropdown / Tabs / Card / Tooltip / Popover / Avatar / Badge / Chip / Switch / Checkbox / Radio / Progress / Spinner / Pagination / Navbar / DatePicker | ✅ **Hero UI**（`@heroui/react` 3.2.6） | 无并行实现 |
| Command（命令面板） | ✅ **项目自建** `layouts/components/command-menu.tsx` | ⚠️ 旧表写「Shadcn（cmdk）」为误：两端无 cmdk 依赖，匹配与键盘导航为自研 |
| Sidebar（侧边栏） | ✅ **项目自建** `layouts/components/app-sidebar.tsx` + `sidebar-menu.tsx` | 建立在 Hero UI 双栏/导航件之上；旧表写的 inset / Cookie 持久化等 Shadcn 特性未使用（折叠态持久化走项目自身偏好存储） |
| Form（表单） | ✅ **react-hook-form + zod** 直接接 Hero UI 字段组件 | 无 shadcn `Form` 适配层；表单技术方案见 §10 |
| Dialog / AlertDialog（ConfirmDialog） | ✅ **Hero UI** Modal / AlertDialog / Drawer | 开合状态一律 `useOverlayState()`（AGENTS §7.2） |
| Toast / 进度条 | ✅ **Hero UI** `Toast`（根路由 `<Toast.Provider placement="top">`）/ `@bprogress` | 两端无 sonner 依赖 |
| DataTable（复杂表格） | ✅ **项目级能力** `components/common/data-table/`（TanStack Table） | 搜索/筛选/排序/分页/行选择/批量/列显隐/URL 同步，不重写 |
| 空态 / 错误态 / 骨架 | ✅ **项目级** `EmptyContent` / `ErrorContent` + Hero UI `Skeleton` | 见 §13 / §14 |

**样式变量统一（React / Next.js）**：

- React / Next.js 维护**一套项目级 Design Tokens**（以 `src/styles/theme.css` 语义变量为基座），Token 数值以 **Hero UI 设计体系为主要参考**。
- Hero UI 组件与项目级自定义组件消费同一套 Token；禁止各自维护独立视觉（圆角、边框、颜色、字体、阴影、间距、Focus / Hover / Disabled、Dark Mode、动画必须一致）。
- 新增组件禁止随意新增颜色 / 圆角 / 阴影 / 字体 / 间距，除非有明确设计需求（与 §5/§6/§7/§8 规则一致）。

**渐进式调整**：

- `/react` 基于 Hero UI 模板实现，**不含 Shadcn UI 组件**；新增功能一律使用 Hero UI，不一次性重构。
- 业务能力优先于组件库替换：不为了组件库统一破坏页面结构、交互、业务逻辑与 DataTable / Form 等基础设施。
- Vue / Nuxt 以 **Nuxt UI v4（`@nuxt/ui`）为唯一 UI 组件库**（2026-09 评审决策，替代原 shadcn-vue / shadcn-nuxt 策略）：组件优先级 Nuxt UI 内置 → 项目级自定义组件 → 第三方库（需评审）；布局必须优先使用官方 Dashboard 套件（`UDashboardGroup` / `UDashboardSidebar` / `UDashboardNavbar` / `UDashboardSearch` 等）；主题直接使用 Nuxt UI 默认 Design Tokens 与 Color System，暗色模式由其内置 color mode 提供；禁止引入 Vuetify、Quasar、Element Plus、PrimeVue、shadcn-vue 等替代库。硬性规则见 `AGENTS.md` §21，操作指引见 `nuxt-ui-guide.md`。

---

## 19. 品牌标识资源（Logo / Favicon）

> **单一真源**：`assets/logo/`。本节是该资源的登记与规则单源（几何常量、命名对照、验收口径）。生成物**不得手工编辑**——改几何请改 SVG 源，再重跑生成脚本（§19.6）。

### 19.1 定稿方案

**方案 03「Monogram B」精修版** —— 深底方章 + 字母 B。字母 B 由「一根主干 + 上下两碗 + 两个字腔」构成，取项目名 **B**etter 的首字母。

| 项 | 值 |
| --- | --- |
| 画布 | `256 × 256`（`viewBox="0 0 256 256"`） |
| 方章外圆角 | `rx = 57`（≈ 22.3%） |
| 方章填充 | 主版本 `currentColor`；静态变体 `#0A0A0A` / `#FFFFFF` |
| 字母 B 圆角 | `rx = 16`（图标几何 `rx = 20`） |
| 字腔圆角 | `rx = 14`（图标几何 `rx = 16`） |
| 图形极性 | 只有两级：方章（前景）/ 字母 B（背景或字块）。**无第三级灰阶、无透明度** |

### 19.2 几何常量

**品牌几何**（`logo.svg` / `logo-dark.svg` / `logo-light.svg`；元素安全框 `60 – 196`）：

| 元素 | x | y | width | height | rx |
| --- | --- | --- | --- | --- | --- |
| 竖柱（主干） | 64 | 64 | 52 | 128 | 16 |
| 上碗 | 112 | 64 | 80 | 52 | 16 |
| 下碗 | 112 | 140 | 80 | 52 | 16 |
| 上字腔（挖空） | 136 | 74 | 36 | 32 | 14 |
| 下字腔（挖空） | 136 | 150 | 36 | 32 | 14 |

- 图形 bbox = `64 – 192`（`128 × 128` 居中），四周留白 `64`。
- 两碗垂直间距 `24`（`64 + 52 = 116` → `140`）；主干底部与下碗底部齐平于 `192`。
- 主干右边界 `116` 与碗左边界 `112` 横向咬合 `4`（防止极限尺寸下主干与碗脱离）。

**图标几何**（`favicon.svg` / `favicon-light.svg`；元素安全框 `52 – 204`）：

| 元素 | x | y | width | height | rx |
| --- | --- | --- | --- | --- | --- |
| 竖柱 | 52 | 52 | 64 | 152 | 20 |
| 上碗 | 112 | 52 | 92 | 60 | 20 |
| 下碗 | 112 | 144 | 92 | 60 | 20 |
| 上字腔 | 136 | 64 | 48 | 36 | 16 |
| 下字腔 | 136 | 156 | 48 | 36 | 16 |

- 图形 bbox = `52 – 204`（`152 × 152`），占画布 59.4% —— 比品牌几何更满，保证 16px 下 B 仍可读：16px 时竖柱 `4px`、两碗间距 `2px`、字腔 `3 × 2.25px`；20px 时依次 `5px` / `2.5px` / `3.75 × 2.81px`。
- 圆角后墨迹最远点距画布中心 `99.2` < PWA maskable 安全圆半径 `102.4`，可安全用作 maskable 图标。
- **为何两档**：品牌几何克制（字标 / ogimg / 大尺寸），图标几何饱满（浏览器标签 16 / 32）。二者是同一套比例规则的两档留白，**不是两套图形语言**。

### 19.3 资源清单与命名对照

⚠️ **命名陷阱**：`assets/logo/` 按「图形自身外观」命名，`apps/*/public/` 按「用于哪套主题」命名——**两者语义相反**。这是刻意对齐仓库既有资产名（现有代码 `import logo from "/logo.svg"`），装配时必须按下表映射，不要「顺手统一」。

| `assets/logo/`（真源，按外观） | 外观 | 装配到 `apps/*/public/`（按主题） |
| --- | --- | --- |
| `logo.svg` | `currentColor` 方章 + 挖空 B | —（不装配；供内联 SVG / ogimg 自动反色） |
| `logo-dark.svg` | 黑底白块 | `logo.svg`（浅色主题用） |
| `logo-light.svg` | 白底黑块 | `logo-dark.svg`（深色主题用） |
| `favicon.svg` | 图标几何，`prefers-color-scheme` 双态 | `favicon.svg` |
| `favicon-light.svg` | 图标几何，白底黑块单态 | `favicon_light.svg`（仅 react / next） |
| `favicon.ico` | 16 / 32 / 48 三尺寸 | `favicon.ico` |
| `logo.png` / `logo-dark.png` | 256 位图 | 同名 |
| `preview.png` | 预览图（设计验收用） | — |

派生位图（各端沿用既有文件名与像素尺寸，零代码改动）：`logo.png`(256) / `logo-dark.png`(256) / `favicon.png`(64) / `favicon-96x96.png`(96) / `favicon_light.png`(64) / `apple-touch-icon.png`(180) / `web-app-manifest-192x192.png` / `web-app-manifest-512x512.png`。

> **装配范围与 head 声明（2026-09-22 补，背景见 `docs/launch-audit.md` #5）**：上面这套 PNG 目标表历史上只列 react / next / website，**Vue / Nuxt 长期只拿到 SVG/ICO**，缺 `apple-touch-icon.png` 与 `web-app-manifest-*.png`，且两端页面里根本没声明这些图标——Nuxt 甚至没有任何 `app.head` 块，标签页图标纯靠浏览器自动请求 `/favicon.ico` 兜底。现已把 vue / nuxt 补入脚本目标表（`favicon_light.png` 是 react / next 的历史兼容项，不给 vue / nuxt 复制），并由脚本生成 `site.webmanifest`，两端 head 补齐 `icon / alternate icon / 96 PNG / apple-touch-icon / manifest` 五条 link。
> ⚠️ **光生成资产不等于生效**：新增端或新增图标时，必须同时改 `build-assets.py` 的目标表**和**该端的 head 声明（Next 端例外，走 `src/app/` 文件约定 metadata），否则文件躺在 `public/` 里没人引用。验收口径：查看渲染出的 HTML `<head>` 有上述 link，且 iOS 添加到主屏显示的是 Monogram B 而非网页截图。

### 19.4 硬性规则

1. **单色几何**：只允许两级极性；禁止引入渐变 / 滤镜 / 位图 / 描边补偿 / `fill-opacity` 层次。
2. **单一真源 + 单一几何**：亮暗两版必须是**同一份几何、只换填充色**，禁止为视觉对齐单独调整某一版的坐标或线宽。主版本 `logo.svg` 用 `currentColor` + `<mask>` 挖空实现自动反色，**禁止为反色维护第二份几何定义**。
3. **亮暗等价**：两版块面积 / 圆角 / 间距逐像素一致（口径见 §19.5）。
4. **极限底色自洽**：纯黑底取白、纯白底取黑，块面积不变（ogimg 黑白风格要求，AGENTS §19）。
5. **不得绕过生成脚本**：`favicon.ico` 与派生 PNG 全部由脚本产出，禁止手工替换或只改某一端。
6. **几何变更必须重新验收**：改动 §19.2 任何数值后，重跑脚本并确认 §19.5 各项通过。

### 19.5 验收结果（2026-09-14 实测）

| 检查项 | 结果 |
| --- | --- |
| 亮暗两版一致性（品牌几何 128px，逐像素角色比对） | 比对 `16354` 像素，**不一致 `0`**；Alpha 通道最大差 `0`；两版字块均 `2913` 像素 |
| 忽略区 | `30` 像素 —— 圆角外缘 alpha ≤ 31 的不可见毛边（8bit 预乘取整噪声，非几何差异） |
| `favicon.ico` 内含尺寸 | `16` / `32` / `48` |
| SVG 色值扫描 | `logo.svg` 仅 `currentColor`（hex 扫描为空）；静态变体色值只出现在 CSS 变量默认值中，可被 `--ba-logo-plate` / `--ba-logo-mark` 覆盖 |

自检明细（含 16 / 20px 字符栅格）由脚本输出到临时目录 `report.json`，重跑即可复现。

### 19.6 生成方式

```bash
# Windows（本仓库已验证环境；需 Pillow + 本机 Chrome 或 Edge）
C:\Users\Administrator\.workbuddy\binaries\python\envs\default\Scripts\python.exe assets/logo/build-assets.py
```

- 脚本是 `assets/logo/` 全部资源与各端 `apps/*/public/` 图标资产的**唯一生成入口**。
- 输出：`assets/logo/*`（含 `preview.png`）+ `apps/*/public/*`；同时打印验收自检与控制台字符栅格。
- 设计过程稿（三方案并排 / 精修前后对照 / 像素放大自检）：`.workbuddy/design/logo-drafts/compare.html`；其所需位图由同目录 `build-compare.py` 生成（`importlib` 复用 `render()`，避免两份栅格化实现漂移）。

---

## 20. 变更记录

| 日期 | 版本 | 说明 |
| --- | --- | --- |
| 2026-08-21 | v0.1 | 基于 Shadcn Admin v2.2.1 源码分析产出初版 UI Spec |
| 2026-08-21 | v0.2 | Phase 1B 落地记录：品牌化、Sidebar 调整、页面占位、Demo 清理、中文化 |
| 2026-08-22 | v0.3 | UI 组件库策略更新：React / Next.js 以 Hero UI 为主 + Shadcn UI 补充（§18.3）；样式变量以 Hero UI 设计体系为主要参考；Vue / Nuxt 保持 Shadcn UI |
| 2026-09-02 | v1.0 | 文档重构：基于当前 React Hero UI 基准版本更新，移除 Shadcn Admin 历史引用与 Phase 1B 规划表述，同步页面结构与技术栈现状 |
| 2026-09-03 | v1.1 | 新增组织架构图谱页面规划与交互边界（§1.3，阶段 4，未实施）；明确四端图谱 / 图表一致性原则：实现库可不同（React/Next → @xyflow/react + Recharts；Vue/Nuxt 待其对应阶段决策），视觉靠本规范对齐 |
| 2026-09-05 | v1.2 | Vue / Nuxt 组件库策略切换为 **Nuxt UI v4**（头部策略、§1.1 差异注、§18.3）；同步 `AGENTS.md` §21 与 `docs/nuxt-ui-guide.md` |
| 2026-09-12 | v1.3 | 文档整合：§19 Phase 1B 落地记录迁入 progress.md（Phase 1B 条目），本文件不再保存落地流水账；§20 变更记录顺延为 §19 |
| 2026-09-14 | v1.4 | 新增 §19 品牌标识资源（Logo / Favicon）：登记方案 03「Monogram B」精修定稿的几何常量、双几何策略（品牌 64–192 / 图标 52–204）、`assets/logo/` 与 `apps/*/public/` 的命名对照、硬性规则与验收结果；原 §19 变更记录顺延为 §20 |
| 2026-09-14 | v1.5 | 补齐 Next 端文件约定图标：`apps/next/src/app/{favicon.ico,icon0.svg,icon1.png,apple-icon.png}` 纳入脚本生成与 §19.3 登记（该组优先级高于 `metadata.icons`，此前只换 `public/` 会残留旧品牌图标）；§19.4 / §19.6 同步 |
| 2026-09-17 | v1.6 | 架构图谱去虚拟根 + 默认折叠（§1.3 交互）：移除顶部「Better Admin」虚拟根节点（顶级组织直接作为根层），初始仅展开前两级、更深层级默认收起，四端同步；语言包删除 rootBadge / rootSubtitle 键 |
| 2026-09-22 | v1.2 | **Shadcn UI 层级作废（用户拍板，`docs/launch-audit.md` #18）**：§18.3 由三级（Hero UI → Shadcn → 自定义）改为**两级（Hero UI → 项目级自定义组件）**，选型对照表按实际实现重写（原文标注为 Shadcn 的 Command / Sidebar / Form / Dialog / Toast 实为项目自建或 Hero UI 组件，两端从无 shadcn / radix / cmdk / sonner 依赖，也无 `src/components/ui/`）；§10.1 表单「现状」按实现重写（真实形态是 `useForm` + `Controller` 包 Hero UI 字段件，原文列的 `FormProvider` / `FormItem` / `FormMessage` / `h-9` / `text-destructive` 在代码里一个都不存在）；§8 圆角同步改为 HeroUI 派生刻度；文首、§17 技术栈表、组件优先级与 import 白名单一并校正。`AGENTS.md` §2/§7.1-7.3/§18、`requirements.md` §2/§4/§7.3/§9/§12/§14 与架构图、`README.md`、`docs/react.md` 同步。 |
| 2026-12-13 | v1.7 | §18.3 补 Svelte 端组件库策略指引（shadcn-svelte，规划中；规则见 `AGENTS.md` §22 与 `shadcn-svelte-guide.md`），并把「禁止引入 Shadcn UI」标注为仅约束 React / Next.js。不涉及现有两端代码 |
