# Better Admin

> 基于统一设计与业务逻辑，使用 React、Vue、Next.js、Nuxt、Svelte、NestJS 与 Java 等现代技术栈实现的全栈 Admin 系统。

> **文档性质**：业务需求真源（What），实现细节与状态见各专项文档；本文描述「当前是什么」，阶段性进度见 `progress.md`。

## 1. 项目概述

### 1.1 项目名称

**Better Admin**

仓库名称：

```text
better-admin
```

### 1.2 项目定位

Better Admin 是一个基于现代 Web 技术栈构建的全栈 Admin 系统。

项目以 **React 版本（基于 Hero UI 实现）** 作为前端 UI / UX 的基准（UI Source of Truth）；不同技术栈采用各自的 UI 组件库（React / Next.js：**Hero UI + 项目级自定义组件**；Vue / Nuxt：**Nuxt UI v4**；Svelte：**shadcn-svelte**），在保持整体视觉风格、页面结构和交互体验一致的前提下，分别使用不同的前端及全栈技术进行实现。

项目的核心目标不是开发多套不同的后台系统，而是：

> **同一套产品、同一套 UI、同一套业务逻辑、同一套数据库，使用不同技术栈完成实现。**

通过这种方式，对比和实践 React、Vue、Next.js、Nuxt、NestJS 等现代 Web 技术栈。

---

# 2. 项目目标

## 2.1 核心目标

最终完成一套完整、可实际使用的 Admin 系统，并提供以下前端实现：

- React
- Vue
- Next.js
- Nuxt
- Svelte（纯前端 SPA，默认连接 NestJS API；M0–M4 已实现，2026-12-18 已合入 `main` 并首次上线，30 项可适用功能全部 ✅）

同时提供独立的 NestJS 后端服务，为 React、Vue 和 Svelte 提供 API 支持；另有一个与 NestJS 平行的 **Java 后端**，实现同一份契约，只交付代码、不提供线上地址。

---

## 2.2 技术栈目标

项目最终包含：

| 技术栈 | 定位 | 后端方式 |
| --- | --- | --- |
| React | 前端 | NestJS API |
| Vue | 前端 | NestJS API |
| Next.js | 全栈 | Next.js Server |
| Nuxt | 全栈 | Nuxt Server / Nitro |
| NestJS | 后端 API | PostgreSQL |
| Svelte | 前端（M0–M4 已实现并已上线，30 项可适用功能全部 ✅） | NestJS API |
| Java | 后端 API（与 NestJS 平行；仅交付代码，不部署） | PostgreSQL |

数据库统一使用：

- PostgreSQL
- Supabase 托管

---

# 3. 总体架构

项目目录：

```text
better-admin/
├── apps/                    # 全部可独立运行 / 构建 / 部署的应用
│   ├── next/                # Next.js 全栈实现
│   ├── nuxt/                # Nuxt 全栈实现
│   ├── react/               # React（UI 基准；Hero UI + 项目级自定义组件）
│   ├── vue/                 # Vue + Nuxt UI
│   ├── svelte/              # Svelte 纯前端 SPA（shadcn-svelte；默认连接 NestJS API）
│   ├── nest/                # NestJS 后端 API
│   ├── java/                # Java 平行后端（只交付代码，不部署）
│   └── website/             # 官方文档站（Next 16 + Fumadocs）
├── docs/                    # 项目文档
├── assets/                  # 跨端共享的品牌资产真源（assets/logo/）
├── scripts/                 # 仓库级脚本（sync-versions 等）
├── README.md
├── AGENTS.md
└── package.json             # 仅产品级元数据与 version（不放依赖，非 Workspace 配置）
```

> 单仓库 / 多独立应用：**仓库不引入 pnpm workspace**，各应用有自己的 lockfile，可独立 install / build / deploy（`AGENTS.md` §3、§15）。

---

# 4. 各项目职责

## 4.1 React

目录：

```text
apps/react
```

定位：

> React 前端版本。

基础：

- React
- Tailwind CSS
- TypeScript
- UI 组件库：**Hero UI + 项目级自定义组件**（两级；Shadcn 层级已作废，见 §7.3）

React 版本（`/react`）基于 Hero UI 模板实现，不含 Shadcn UI 组件。UI 组件库策略遵循「渐进式调整」：新增功能优先 Hero UI，不做一次性大规模重构。

React 不直接连接数据库。

数据请求：

```text
React
  ↓
NestJS API
  ↓
PostgreSQL
```

---

## 4.2 Vue

目录：

```text
apps/vue
```

定位：

> Vue 前端版本。

Vue 需要尽可能还原 React 版本的：

- 页面结构
- UI 设计
- 组件
- 交互
- 数据展示
- 用户体验

Vue 不直接连接数据库。

数据请求：

```text
Vue
  ↓
NestJS API
  ↓
PostgreSQL
```

---

## 4.3 Next.js

目录：

```text
apps/next
```

定位：

> Next.js 全栈版本。

Next.js 需要独立实现：

- 页面
- UI
- API
- 服务端逻辑
- 数据库访问
- 用户认证
- 权限控制

Next.js 不依赖 NestJS API。

数据流：

```text
Browser
   ↓
Next.js
   ↓
PostgreSQL
```

---

## 4.4 Nuxt

目录：

```text
apps/nuxt
```

定位：

> Nuxt 全栈版本。

Nuxt 需要独立实现：

- 页面
- UI
- API
- Server API
- 服务端业务逻辑
- 数据库访问
- 用户认证
- 权限控制

Nuxt 不依赖 NestJS API。

数据流：

```text
Browser
   ↓
Nuxt
   ↓
PostgreSQL
```

---

## 4.5 NestJS

目录：

```text
apps/nest
```

定位：

> 独立后端 API 服务。

NestJS 主要为 React 和 Vue 提供后端能力。

职责包括：

- REST API
- 用户认证
- 用户管理
- 角色管理
- 权限管理
- 菜单管理
- 系统配置
- 日志
- 数据库访问
- 业务逻辑

数据流：

```text
React / Vue / Svelte
      ↓
NestJS
      ↓
PostgreSQL
```

---

## 4.6 Java（已交付）

目录：

```text
apps/java
```

定位：

> 与 NestJS 平行的后端实现。

Java 用 Spring Boot + jOOQ 实现同一份 API Contract，不单独定义接口；数据访问层用 jOOQ（ADR 0007），表结构映射由代码生成、不手写，迁移仍只从 NestJS 端发起。契约、认证、RBAC、演示模式的约束与 NestJS 相同，功能与 NestJS 对齐，已通过框架无关契约测试 77/77 操作验证（`tests/contract` Java 目标，CI `java` job）；令牌、bcrypt 哈希与 Nest 双向互认。**Java 端只交付代码**：不部署、不提供线上地址，只在本地与 CI 中运行。

数据流：

```text
Browser
   ↓
Java
   ↓
PostgreSQL
```

---

## 4.7 Svelte（M0–M4 已实现并已上线）

目录：

```text
apps/svelte
```

定位：

> Svelte 纯前端版本。

Svelte 用 SvelteKit 的 SPA 模式（关闭 SSR），组件库为 shadcn-svelte，不自带服务端、不写第四个后端；默认连接 NestJS API，线上域名为 `svelte.better-admin.cc`；页面结构与交互对齐 React 基准。M0–M4 已全部实现：30 项可适用功能全部 ✅（Playground 为 9 页演示 + 1 页不支持提示，仅 `react-okr-tree` 保留提示页；标签栏与列设置键盘排序对齐 React），2026-12-18 验收通过并首次上线（`svelte.better-admin.cc`）。

数据请求：

```text
Svelte
  ↓
NestJS API
  ↓
PostgreSQL
```

---

# 5. 数据库设计

## 5.1 数据库

统一使用：

> PostgreSQL

由 Supabase 提供数据库托管。

Supabase 在本项目中主要作为：

> **PostgreSQL 数据库托管平台**

---

## 5.2 Supabase 使用范围

项目不依赖 Supabase 的以下能力：

- Supabase Auth
- Supabase Row Level Security
- Supabase Edge Functions

**Storage 例外（v1.5.0）**：用户头像允许使用 Supabase Storage（公开读 bucket `avatars`）。上传由服务端持有密钥中转完成，浏览器端不接触 Storage 密钥，不使用 Storage RLS 策略；API 密钥使用新体系 Secret key（`sb_secret_` 前缀）。

数据库按照普通 PostgreSQL 使用。

数据库连接由服务端负责。

---

## 5.3 数据库访问原则

浏览器端禁止直接访问 PostgreSQL。

React：

```text
Browser
 ↓
React
 ↓
NestJS
 ↓
PostgreSQL
```

Vue：

```text
Browser
 ↓
Vue
 ↓
NestJS
 ↓
PostgreSQL
```

Next：

```text
Browser
 ↓
Next.js
 ↓
PostgreSQL
```

Nuxt：

```text
Browser
 ↓
Nuxt
 ↓
PostgreSQL
```

数据库连接信息只允许存在于服务端环境变量中。

---

# 6. ORM

TypeScript 技术栈统一使用：

> Drizzle ORM

没有 Drizzle 实现的技术栈是唯一例外（ADR 0007）：Java 端使用 jOOQ 开源版，表结构映射由代码生成、不得手写。例外不改变的是——Schema 真源与迁移只在 NestJS 端，所有后端的数据库 Schema 和数据访问方式尽可能保持一致。

例如：

```text
Next.js ── Drizzle ──┐
Nuxt ──── Drizzle ──┤
NestJS ── Drizzle ──┤
Java ──── jOOQ ─────┤
                    ↓
              PostgreSQL
```

数据库 Schema 应尽量保持一致。

---

# 7. UI 与设计规范

## 7.1 设计基准

**React 是 Better Admin 的 UI Source of Truth**（页面结构、UI 设计、交互、UX、Design Tokens、组件行为）。

React 版本（`/react`）基于 Hero UI 模板实现（UI 组件库策略见 §7.3）。

Vue、Next.js、Nuxt.js 版本按照 React 版本实现页面结构与交互。

UI 组件库策略（§7.3）：React / Next.js 以 **Hero UI + 项目级自定义组件** 两级；Vue / Nuxt 以 **Nuxt UI v4 为主**（唯一组件库，规则见 `AGENTS.md` §21）。

---

## 7.2 UI 一致性要求

五个前端版本需要尽可能保持一致：

### 页面

- Dashboard
- 用户管理
- 角色管理
- 权限管理
- 菜单管理
- 日志
- 其他业务页面

### UI

- Sidebar
- Header
- Breadcrumb
- Table
- Form
- Dialog
- Drawer
- Dropdown
- Command
- Tabs
- Card
- Button
- Input
- Select
- Date Picker
- Toast
- Pagination
- Empty State
- Loading State
- Error State

### 视觉

需要保持：

- 色彩体系一致
- 字体体系一致
- 间距一致
- 圆角一致
- 阴影一致
- 图标风格一致
- Dark Mode 一致
- Responsive 行为一致

---

## 7.3 UI 组件库策略与样式变量

### 组件库定位

```text
React       → Hero UI + 项目级自定义组件
Next.js     → Hero UI + 项目级自定义组件
Vue         → Nuxt UI v4（唯一组件库）
Nuxt.js     → Nuxt UI v4（唯一组件库）
Svelte      → shadcn-svelte（唯一组件库）
```

> ⚠️ 2026-09-22：**Shadcn UI 层级作废**（用户拍板，见 `docs/launch-audit.md` #18）。本节此前把 Shadcn 写成 React / Next.js 的「补充层」并给出三级优先级，但两端从未引入过 shadcn / radix / cmdk / sonner，也无 `src/components/ui/` 目录；原「补充」列点名的 Command / Sidebar / Form / Dialog / Toast 实为项目自建组件或 Hero UI 组件（实际归属见 `ui-spec.md` §18.3 的选型对照表）。

### 组件选择优先级（React / Next.js）

```text
Hero UI 内置组件
  ↓  没有对应组件 / 不适合当前场景（须在代码注释说明原因）
项目级自定义组件（基于 Hero UI 原子组件拼装）
```

即：**Hero UI > 项目级自定义组件**（两级，无第三层组件库）。

- Hero UI 已提供满足需求的组件（Button / Input / Textarea / Select / Autocomplete / Dropdown / Modal / Drawer / Tabs / Card / Tooltip / Popover / Avatar / Badge / Chip / Switch / Checkbox / Radio / Progress / Spinner / Pagination / Navbar / DatePicker / DateRangePicker / Table 等）必须优先使用。
- Hero UI 未覆盖的场景（Command 命令面板、Sidebar、DataTable、复杂表单组合等）一律用**项目级自定义组件**实现——这些当前都已是项目自建组件，不得改为引入新组件库。
- 禁止同类组件无规则混用；禁止为引入第三套组件库（含 Shadcn UI）而不做 `AGENTS` §15 依赖评审。

### 渐进式调整（React / Next.js）

- `/react` 基于 Hero UI 模板实现，不含 Shadcn UI 组件；不一次性重构。
- 新增功能优先使用 Hero UI；修改已有组件时按实际收益决定是否迁移。
- 不破坏现有页面结构与业务逻辑；DataTable 等复杂组件不因组件库统一而强行重写，**业务能力优先于组件库替换**。

### 样式变量（React / Next.js）

React / Next.js 的样式变量、设计 Token、主题变量以 **Hero UI 设计体系为主要参考**，形成一套项目级 Design Tokens：

```text
Hero UI Design System
        ↓
项目 CSS Variables / Design Tokens
        ↓
Hero UI + 项目级自定义组件
```

需要统一：主色、次要颜色、Background / Foreground、Content、Border / Divider、Focus / Hover / Active / Disabled、Radius、Typography、Font Size、Font Weight、Spacing、Shadow、Transition、Dark Mode / Light Mode。

项目级自定义组件复用项目级变量进行适配，最终产品必须看起来像同一个设计系统，不允许 Hero UI 与自定义组件各自保持完全不同的默认视觉。

### Form 技术方案

React / Next.js 表单保持 **React Hook Form + Zod**，不因 UI 组件库改变表单校验方案与业务逻辑；UI 控件选择遵循「Hero UI 优先，无对应时用项目级自定义组件」。

Vue / Nuxt 表单统一 **UForm + Zod**（Nuxt UI 表单容器 + zod schema 校验；vee-validate 经评审不引入）。

### Vue / Nuxt

- Vue / Nuxt 以 **Nuxt UI v4（`@nuxt/ui`）为唯一 UI 组件库**（2026-09 评审决策，替代原 Shadcn UI 策略）。
- 组件优先级：Nuxt UI 内置组件 → 项目级自定义组件（基于 Nuxt UI 原子拼装）→ 第三方组件库（需评审）；禁止引入 Vuetify、Quasar、Element Plus、PrimeVue、shadcn-vue 等替代 UI 库。
- 主题直接使用 Nuxt UI 默认 Design Tokens 与 Color System，暗色模式由其内置 color mode 提供；页面结构、布局骨架、交互行为与 React 基准一致，组件视觉使用 Nuxt UI 默认风格。
- 硬性规则与操作指引见 `AGENTS.md` §21 与 [`nuxt-ui-guide.md`](nuxt-ui-guide.md)。
- Svelte 以 **shadcn-svelte 为唯一组件库**（M0 已落地，M1 已实现并通过本地自检与验收修复）：组件以源码拷入仓库（`src/lib/components/ui/`，导入别名 `#lib`），运行形态为 SvelteKit SPA 模式（`ssr = false` + `adapter-static` fallback `index.html`）；硬性规则与操作指引见 `AGENTS.md` §22 与 [`shadcn-svelte-guide.md`](shadcn-svelte-guide.md)。
- Svelte 表单与暗色（M0 定稿）：表单校验用 **Zod 4 + shadcn-svelte `Field`**（`data-invalid` / `aria-invalid` / `Field.Error` 校验态）——`sveltekit-superforms` 面向 SvelteKit form actions 与服务端校验，纯 SPA 无服务端承载点，不引入；暗色切换器定稿 **`mode-watcher` 1.1.0**（system / light / dark 三态，`.dark` 类）。服务端状态 `@tanstack/svelte-query` 5.90.2，表格 `@tanstack/svelte-table` 9.3.2。
- Svelte M2 配套依赖评审（2026-12-16，AGENTS §15 / §18.10）：公告富文本选 **Tiptap v3**（`@tiptap/core` + `@tiptap/starter-kit` + `@tiptap/pm` 3.34.0，框架无关核心 + 原生 Svelte 5 编辑器组件包装，无官方 Svelte 绑定；Vue 端同源 Tiptap）+ **DOMPurify 3.5.0** 做渲染前消毒（对齐 React / Vue `sanitizeNoticeHtml` 白名单）；架构图谱选 **`@xyflow/svelte` 2.1.0**（对齐 Vue 端 `@vue-flow/core` 的节点 / 平移 / 缩放能力；树布局 `org-chart-layout.ts` 自实现，不引 d3-hierarchy）；通讯录 Excel 导出用 **`write-excel-file` 4.1.1**（与 React / Vue 同库，浏览器入口动态 import）；Dashboard 图表用 **`@unovis/svelte` + `@unovis/ts` 1.8.1**（与 Vue 端同引擎同版本），KPI 数字滚动用 **`@number-flow/svelte` 0.4.2**（与 React 端 `@number-flow/react` 等价）；测试环境新增 dev 依赖 **`jsdom` 30.0.1** 承载 DOMPurify 消毒回归。均精确锁版本，记录见 `shadcn-svelte-guide.md` §6 / §8.3 与 `mechanisms.md` §62。
- Svelte M4 Playground 配套依赖评审（2026-12-17，AGENTS §15 / §18.10，用户确认方案 B）：新增通用依赖 **`motion@13.2.0`**（vanilla `animate` / `spring` / `inView`，用于 code-block 复制图标、animated-counter 滚轮、grid-reveal 说明条、github-activity tooltip、loaders spinner 旋转；不引 Svelte 绑定，保留 CSS 等效动画）与 **`prismjs@1.30.0`**（与 React / Vue 同源代码高亮，按语言动态加载组件），dev 新增 **`@types/prismjs@1.26.6`**；其余 Playground 复用既有 `@number-flow/svelte`、原生 Canvas / DOM，不引入新的 UI 组件库。`react-okr-tree` 无 Svelte 包，按方案 B 保留菜单与路径并展示 Svelte 本地常量提示，不改语言包 JSON（2026-12-18 更新：`theme-switch-animation@0.8.0` 已提供 `theme-switch-animation/svelte` 适配，页面已接入，见下条）。记录见 `shadcn-svelte-guide.md` §6 / §8.8。
- Svelte Playground 主题切换动画接入（2026-12-18，AGENTS §15 / §18.10）：`theme-switch-animation@0.8.0` 提供 `theme-switch-animation/svelte`（`createThemeAnimation` action + readable store，支持受控模式）；Svelte 按精确版本新增通用依赖 **`theme-switch-animation@0.8.0`**，`/playground/theme-switch-animation` 由不支持提示页改为演示页，受控模式接入既有 `designTheme` store（`isDark` getter + `onChange` 调 `applyThemeModeInstant`），对齐 React / Vue 版 15 类动画与 5 类 `reverse` 控件，不改语言包 JSON；`pnpm-workspace.yaml` 因发布不足 24h 临时放行该版本；仅 `react-okr-tree` 无 Svelte 包并保留提示页。记录见 `shadcn-svelte-guide.md` §6 / §8.8。
- 全端 `theme-switch-animation` 统一升级至 **0.8.0**（2026-12-18，AGENTS §15 / §18.10）：React / Next / Vue / Nuxt / Website 五端由 `0.6.1` 升级到 `0.8.0`（Svelte 原已为 `0.8.0`），依据本地库 `E:/personal-project/theme-switch-animation` CHANGELOG——0.6.2 仅 README 调整；0.7.0 `reverse` 补接 `HEXAGON` / `TRIANGLE`（接入面 9 → 11）；0.7.1 统一 duration / animationType / easing 非法值回落、修复 Nuxt 类型声明重复导出、受控模式观察器收紧、`blurMaskCache` 64 条 LRU 等；0.8.0 新增 `./svelte` 适配。现有调用 API 向后兼容，无破坏性变更；五端演示页 `reverse` 控件仍按既有 5 类口径、不改语言包；五端 `pnpm-workspace.yaml` 的 `minimumReleaseAgeExclude` 由过期的 `theme-switch-animation@0.6.1` 更新为 `@0.8.0`（发布于 2026-12-17，不足 24h 临时放行，到期后删除）。
- 全端 `theme-switch-animation` 统一升级至 **0.9.0**（2026-12-30，AGENTS §15 / §18.10）：React / Vue / Next / Nuxt / Svelte / Website 六端由 `0.8.0` 升级到 `0.9.0`（精确锁版），依据本地库 `E:/personal-project/theme-switch-animation` CHANGELOG——修复 `CIRCLE_BLUR` 末帧覆盖（P0-01）、受控模式属性同步判定（P0-02）、非受控跨标签页同步（P0-03）、Svelte 受控 `isDark` 派生与订阅换绑（P0-04）；转场注入样式沿用页面已有 CSP nonce；Nuxt 模块兼容 `@nuxt/kit` 3.0–3.5.3 并补齐全局类型；补导出 `MaskGeometry` / `QrGridMaskSpec` 及运行时边界收敛（duration 上限 60000ms、`darkClassName` 单 token 校验等）。现有调用 API 向后兼容，无破坏性变更；六端演示页 / 官网 `ThemeToggle` 调用保持不变；0.9.0 发布于 2026-12-25，远超 24h，无需 `minimumReleaseAgeExclude`。
- 全端 `theme-switch-animation` 统一升级至 **0.9.1**（2026-12-31，AGENTS §15 / §18.10）：六端由 `0.9.0` 升级到 `0.9.1`（精确锁版），依据本地库 CHANGELOG——修复 reverse 模式末帧覆盖（CIRCLE / DIAMOND / HEXAGON / CLOCK_SWEEP / TRIANGLE）与 CLOCK_SWEEP 反向起始帧，并补 Chromium 首/末帧像素证据（CI）；无 API 变更，六端演示页 / 官网调用保持不变；0.9.1 发布于 2026-12-31 01:37，不足 24h，六端 `pnpm-workspace.yaml` 临时加入 `minimumReleaseAgeExclude: theme-switch-animation@0.9.1`（到期后删除）。

---

# 8. API 设计

React、Vue 和 Svelte 使用 NestJS API。

API 应采用统一的 RESTful API 设计。

例如用户模块：

```http
GET    /api/users
GET    /api/users/:id
POST   /api/users
PUT    /api/users/:id
DELETE /api/users/:id
```

---

## 8.1 API 返回结构

成功响应统一：

```json
{
  "data": {}
}
```

列表响应：

```json
{
  "data": [],
  "pagination": {
    "page": 1,
    "pageSize": 20,
    "total": 100
  }
}
```

错误响应统一：

```json
{
  "code": "USER_NOT_FOUND",
  "message": "用户不存在"
}
```

---

# 9. API Contract

API Contract 的唯一事实来源是 [`apps/nest/openapi/openapi.yaml`](../apps/nest/openapi/openapi.yaml)（Contract-First：先定契约再实现；当前 v1.14.13，48 条路径 / 77 个 path+method 操作）。

- 前端实现（React / Vue / Next.js / Nuxt / Svelte）、NestJS 与 Java 端均以该文件为准：路径、方法、信封、错误码、分页结构逐字一致；
- 业务错误码（大写蛇形）统一登记在契约中，禁止散落各端实现；
- 修改契约时必须评估前端各实现 + NestJS + Java 端的影响并同步（见 `AGENTS.md` §6）。

---

# 10. 业务功能

核心业务模块与组织中心。各模块的实现状态见 `docs/feature-matrix.md`（共 30 行，首批四端全部对齐 30/30；Svelte 端已上线，30 项可适用功能全部 ✅；Java API 列全部 ✅）。

## 10.1 用户管理

- 用户列表：三态（首屏骨架 / 空态 / 错误重试）、信息合并展示、最近登录、个人链接图标跳转
- 创建用户（初始密码按密码策略）、编辑用户（表单抽屉，含角色授权与组织关联）
- 删除用户（软删）、批量删除
- 用户状态（停用 / 启用；写保护三层规则：本人 / 内置 admin / super_admin 绑定用户）
- 重置密码（按密码策略）
- 用户搜索、筛选、分页、排序；DataTable 列设置（可见性 + 拖拽排序持久化）

## 10.2 角色管理

- 角色列表（三态）、创建角色、编辑角色、删除角色
- 菜单授权抽屉（GRANT 权限位门控，勾选模型全量替换）
- super_admin 角色保护：不可删除 / 不可停用 / 授权不可修改；绑定变更仅限超管操作者，并受「最后活跃超管」不变量守卫（契约 v1.9.0，机制见 `docs/mechanisms.md` §5）

## 10.3 权限管理（只读）

- 权限点为**只读的位掩码枚举字典**：由代码与契约定义，不在界面创建 / 编辑 / 删除
- 列表展示位值、名称与说明；新增权限点随契约版本扩展（如 EXPORT / GRANT）

## 10.4 菜单管理

- 树形菜单 CRUD（含 add-child）、菜单排序
- 菜单与权限位关联，支持 i18n key、路由地址、图标、keepAlive 等配置
- 搜索过滤；编辑防环

## 10.5 Dashboard

包含：

- 数据统计
- 图表
- 最近活动
- 用户数据
- 系统状态
- 快捷操作

（**已实现**：首批四端 + Svelte + NestJS 全 ✅；数据由单一聚合接口 `GET /stats/overview` 提供（`loginTrend` 固定近 30 日，7/30 日区间由前端本地截取）；页面落地为欢迎横幅与快捷入口、4 张 KPI 卡（sparkline + 环比）、登录趋势面积图、角色占比环形图、最近动态与最新公告；原始规划项中的「系统状态」未单列区块。实施记录见 `docs/progress.md` 2026-09-19 条目（原方案文档 plan-dashboard-playground.md 已随文档清理删除）。）

## 10.6 日志

- 操作日志 / API 日志 / 登录日志 / 错误日志（类型以字典 `log_type` 为真源，内置枚举降级）
- 列表筛选、详情抽屉、批量删除

## 10.7 我的账户

当前登录用户的自助管理页（非菜单路由，无需权限位，仅要求登录；Tab 分「账号」与「安全」两组）：

账号 Tab：

- 头像：上传前支持裁剪、缩放、旋转；支持删除头像；服务端中转写入 Supabase Storage，每用户一张，同名覆盖
- 基本信息：修改显示名称、电话；维护个人标签（增删，最多 10 个）
- 个人链接：个人网站（裸域名）、GitHub 用户名、X 用户名（输入框固定协议/平台前缀，存裸值；自动剥离粘贴的完整链接前缀）；已在用户列表的「个人链接」列（图标 + Tooltip 外链）与侧边栏用户区「个人链接」子菜单展示
- 账号信息（只读）：用户名、角色、账号状态、注册时间、最近登录时间

安全 Tab：

- 修改邮箱：需验证当前密码，新邮箱全站唯一
- 修改密码：需验证当前密码，新密码展示 5 档强度；成功后所有登录会话失效，需重新登录

## 10.8 字典管理

- 字典类型 + 字典项双栏 CRUD
- 业务字典缓存（保存回填）；业务下拉（用户状态、日志类型等）以字典为真源，字典缺失时内置枚举降级

## 10.9 组织中心

- 组织管理：左树右表、同级拖拽排序（整组重编号）、关键词确认删除、负责人滚动加载选择
- 岗位管理：CRUD + 在职成员穿透抽屉
- 人员通讯录：组织树筛选 + 服务端分页 + EXPORT 权限位门控
- 通讯录 Excel 导出：企业级样式（品牌蓝表头 / 斑马纹 / 状态高亮 / 冻结首行），串行分页批量
- 公告管理：富文本（Tiptap）+ 三粒度发布范围 + 定时发布 + 撤回 + 催读；已读 / 未读名单
- 我的公告：左列表右详情（URL 参数驱动选中）、阅读状态筛选、进详情记首次已读
- 站内信通知：Header 铃铛 + 未读数轮询 + 已读；通知详情为登录可达的消费路由
- 架构图谱：只读可视化（平移 / 缩放 / Fit View / 折叠展开）

---

# 11. 认证与权限

项目不使用 Supabase Auth。

认证体系由应用自身实现。

React / Vue / Svelte：

```text
React / Vue / Svelte
    ↓
NestJS
    ↓
Auth
```

Next.js：

```text
Next.js
 ↓
Auth
```

Nuxt：

```text
Nuxt
 ↓
Auth
```

五个版本需要保持基本一致的：

- 登录
- 登出
- Session
- 用户身份
- 角色
- 权限
- 路由权限
- API 权限

---

# 12. 部署架构

## 12.1 前端

前端按运行形态分两类平台（单一来源见 `AGENTS.md` §17）：

- **React / Vue / Svelte**（纯静态 SPA）与**官方文档站**（静态导出）→ **腾讯云 EdgeOne Makers**：React / Vue 于 2026-12-12 随项目域名迁移由 Vercel 迁入；Svelte 于 2026-12-18 首次上线（`svelte-release` 分支，EdgeOne 构建 Node 固定 `24.18.0`）；三端 SPA 深链回退由各端 `edgeone.json` 的 `rewrites: /* → /index.html` 提供（EdgeOne 仅识别 `/index.html` 作为 SPA fallback，见 mechanisms §53）；构建配置同样在各端 `edgeone.json`，部署以控制台项目配置为准；
- **Next.js / Nuxt**（全栈）→ **Vercel**；
- Next.js / Nuxt 不能用 Workers：服务端 `postgres.js` TCP 直连数据层，Workers 运行时不支持。

部署均按目录触发，各平台机制见 `AGENTS.md` §17 与 `launch-runbook.md` §0.4 / §0.5。

域名统一见 §13 域名规划（单一来源）。

## 12.2 NestJS

NestJS 使用 Render 部署，API 域名见 §13 域名规划。

与 NestJS 平行的 Java 后端（阶段二已交付）**不部署**：只交付代码，在本地与 CI 中运行，没有线上地址。

---

## 12.3 数据库

Supabase PostgreSQL。

最终整体结构：

```text
                         ┌───────────────┐
                         │   Supabase    │
                         │  PostgreSQL   │
                         └───────▲───────┘
                                 │
               ┌─────────────────┼─────────────────┐
               │                 │                 │
             Next              Nuxt              Nest
               │                 │                 │
             Vercel            Vercel            Render
                                                   │
                                          api.better-admin.cc
                                                   ▲
                                              ┌────┴────┐
                                              │         │
                                            React      Vue
                                            EdgeOne     EdgeOne
```

---

# 13. 域名规划

| 项目 | 域名 | 平台 |
| --- | --- | --- |
| 官方文档站 | `www.better-admin.cc`（裸域 `better-admin.cc` 301 到 www） | 腾讯云 EdgeOne Makers（静态导出） |
| Next.js | `next.better-admin.cc` | Vercel |
| Nuxt | `nuxt.better-admin.cc` | Vercel |
| React | `react.better-admin.cc` | 腾讯云 EdgeOne Makers（静态 SPA；2026-12-12 随域名迁移自 Vercel 迁入） |
| Vue | `vue.better-admin.cc` | 腾讯云 EdgeOne Makers（静态 SPA；同上） |
| NestJS API | `api.better-admin.cc` | Render |
| Svelte（M0–M4 已实现并已上线，30 项可适用功能全部 ✅） | `svelte.better-admin.cc` | 腾讯云 EdgeOne Makers（静态 SPA） |

> zone `better-admin.cc` 托管在腾讯云 DNSPod，各端为明文 CNAME，前面没有代理层。

> **Java 端不部署、无域名**：只交付代码，契约一致性由 CI `java` job 的契约测试保证（§4.6）。

> **上线状态（现状）**：React / Vue / Next.js / Nuxt / Svelte / NestJS 与文档站已部署上线，域名全部生效，线上即演示环境（Nest / Next / Nuxt `DEMO_MODE=true`）；Java 只交付代码、不部署。全过程与环境变量见 [`launch-runbook.md`](launch-runbook.md)；上线状态细节以 `AGENTS.md` §17 为准。
> **平台分工（现状）**：React / Vue / Svelte / 文档站在腾讯云 EdgeOne Makers——React / Vue / Svelte 为纯静态 SPA，SPA 深链回退由各端 `edgeone.json` 的 `rewrites` 提供；文档站为静态导出。Next / Nuxt 全栈在 Vercel（`postgres.js` TCP 直连）。NestJS 在 Render，配合 UptimeRobot 每 5 分钟探活 `GET /api/health` 消除免费层冷启动。SPA 在浏览器直连 `api.better-admin.cc/api`，Nest CORS 白名单按域名维持。

---

# 14. 开发原则

## 14.1 功能一致

五个前端版本应尽可能实现相同功能。

不因为技术栈不同而改变产品功能。

Svelte 端（M0–M4 已实现并已上线，30 项可适用功能全部 ✅）同此要求：对齐全部 30 项功能；Playground 仅 `react-okr-tree` 无 Svelte 包，保留菜单与路径并展示不支持提示，保留 `react-okr-tree` 跳过备注。

---

# 14.2 UI 一致

React 作为 UI 基准。

其他版本按照 React 版本进行实现。

---

# 14.3 API 一致

NestJS API 作为 React / Vue 的标准 API。

Next.js / Nuxt.js 自己实现 Server API 时，也尽可能保持相同的 API Contract。Java 后端实现同一份 API Contract，不单独定义接口。

---

## 14.4 数据库一致

所有版本使用相同的 PostgreSQL 数据库 Schema。

禁止不同技术栈维护完全不同的数据库结构。

---

## 14.5 技术栈独立

每个项目应该能够独立运行、独立构建和独立部署。

例如：

```bash
cd apps/react
pnpm dev
```

```bash
cd apps/vue
pnpm dev
```

```bash
cd apps/next
pnpm dev
```

```bash
cd apps/nuxt
pnpm dev
```

```bash
cd apps/nest
pnpm start:dev
```

---

# 15. 项目开发顺序

不建议四套前端同时开发。

> 当前进度：Phase 1-7 全部完成（首批四端功能对齐 30/30）；Phase 8 Java 后端已交付并合入 `main`；Phase 9 Svelte 已合入 `main` 并于 2026-12-18 首次上线（30 项可适用功能全部 ✅）——最新状态以 `AGENTS.md` §19 为准。

推荐按照以下顺序：

```text
Phase 1
React（Hero UI 工程基础）
        ↓
完成 UI 基础（UI 组件策略按 §7.3 渐进演进）

Phase 2
NestJS + PostgreSQL
        ↓
完成后端基础能力

Phase 3
React + NestJS
        ↓
完成第一套完整全栈系统

Phase 4
Vue + NestJS
        ↓
复刻完整系统

Phase 5
Next.js
        ↓
实现 Next.js 全栈版本

Phase 6
Nuxt
        ↓
实现 Nuxt 全栈版本

Phase 7
统一测试
        ↓
部署全部版本
```

Phase 1-7 已全部完成。三项契约基建（框架无关的契约测试套件、契约类型从 openapi.yaml 生成、Playwright 跨端 GUI 冒烟）已完成并合入 `main`。**Phase 8（Java 后端）已完成并合入 `main`，只交付代码、不部署；Phase 9（Svelte 前端）M0–M4 已全部实现并验收通过，2026-12-18 已合入 `main` 并首次上线，30 项可适用功能全部 ✅，M4-5 归档完成**。执行顺序与阶段状态见 [`plan-java-svelte.md`](archive/plan-java-svelte.md)：

```text
Phase 8
Java 后端（apps/java）
        ↓
契约全量实现，一致性验证全绿

Phase 9
Svelte 前端（apps/svelte）
        ↓
按功能矩阵的 Svelte M0–M4 里程碑分批对齐
```

---

# 16. 最终目标

项目最终形成：

```text
Better Admin

├── React
│   └── Hero UI + 项目级自定义组件
│
├── Vue
│   └── Nuxt UI v4
│
├── Next.js
│   └── Hero UI + 项目级自定义组件 · Full-stack
│
├── Nuxt
│   └── Nuxt UI v4 · Full-stack
│
├── Svelte（M0–M4 已实现并已上线，30 项全部 ✅；Playground 9 页演示 + 1 页不支持提示）
│   └── shadcn-svelte · SPA
│
├── NestJS
    └── API Backend
│
└── Java（已交付，仅交付代码）
    └── Spring Boot + jOOQ · API Backend
```

并实现：

```text
同一套 UI
     +
同一套业务
     +
同一套数据库
     +
统一 API Contract
     +
不同技术栈实现
```

最终通过 §13 域名规划中的地址提供在线 Demo（统一上线后生效）。

---

# 17. 项目最终定位

Better Admin 不仅是一个 Admin 模板，也不是对某个开源模板的简单二次开发项目。

它的最终定位是：

> **一个以统一产品为基础，使用 React、Vue、Next.js、Nuxt、Svelte、NestJS 等现代 Web 技术栈进行多版本实现的全栈 Admin 项目。**

项目重点关注：

- Modern Web Development
- Full-stack Development
- React / Vue 技术对比
- Next.js / Nuxt 全栈开发
- NestJS 后端开发
- Java / Spring Boot 后端开发（阶段二已交付）
- Svelte / SvelteKit 前端开发（阶段三 M0–M4 已实现并验收通过（含验收修复与 Playground 移植），2026-12-18 已合入 `main` 并首次上线，30 项可适用功能全部 ✅）
- Hero UI Design（项目级 Design Tokens 以其为参考基准）
- PostgreSQL
- TypeScript
- API Design
- Authentication
- RBAC
- Deployment

通过同一个实际项目，验证和沉淀不同技术栈下的工程实践。
---

# 18. 修订记录

| 日期 | 说明 |
| --- | --- |
| 2026-09-12 | 对齐实际业务：§10 补字典管理与组织中心全套、权限管理改只读口径、用户/角色模块按实际形态修正；§9 改契约事实陈述（openapi.yaml v1.9.0 唯一真源）；§7.3 补 Vue / Nuxt 的 UForm + Zod 方案；域名收敛 §13 单源、补官方文档站与「统一上线」状态标记；§15 补当前进度指针 |
| 2026-12-13 | 扩栈决策落地（用户拍板）：§2 / §4 / §16 新增 Java 后端与 Svelte 前端（均规划中，ADR 0006）；§6 ORM 由「一律 Drizzle」改为 TypeScript 技术栈统一、Java 端用 jOOQ（ADR 0007）；§7.3 补 Svelte 组件库（shadcn-svelte）；§9 契约版本更正为 v1.14.6，§10 / §15 对齐数字更正为 30 项；§14 补两端的一致性要求；§15 追加 Phase 8 / 9（未开始） |
| 2026-12-13 | 扩栈第二轮确认（用户拍板）：Svelte 端默认连接 NestJS API，线上域名 `svelte.better-admin.cc`（§2 / §4.7 / §13）；Java 端只交付代码、不部署、不提供线上地址，以契约一致性验证全绿为完成标准（§2 / §4.6 / §12.2）；三项契约基建获准先行，在 Phase 8 之前完成（§15），执行计划见 [`plan-java-svelte.md`](archive/plan-java-svelte.md) |
| 2026-12-15 | 阶段二 Java 后端交付（B0–B5，分支 `feat/java-backend`）：§4.6 现状改为已交付（契约测试 77/77 操作全绿、与 Nest 令牌 / 密码互认）；§2 / §9 / §10 / §12.2 / §14.3 / §15 / §16 / §17 的「Java 规划中」表述同步为已交付；Phase 9（Svelte）仍规划中未开始 |
| 2026-12-15 | 阶段二已验收合入 `main@cf709793`；阶段三 Svelte 按用户要求拆为 M0 + M1 首次验收 / 合入 / 上线，线上验证后再做 M2–M4 并第二次合入上线。Svelte 仍未开始实现 |
| 2026-12-16 | 阶段三（上）M0 + M1 完成实现、本地自检与验收修复；按用户 2026-12-16 口径改为一次交付：阶段三（上）+（下）在同一分支 `feat/svelte-frontend` 全部完成（M0–M4）后一次验收、一次合入 `main`、一次部署上线；§2 / §4.7 / §7.3 / §10 / §13 / §14.1 / §15 / §16 / §17 的 Svelte 现状同步 |
| 2026-12-16 | 阶段三（下）M2（组织中心 8 项 + Dashboard + 公告富文本 / 架构图 / Excel 导出选型）完成实现并通过本地七门禁：§7.3 追加 Svelte M2 配套依赖评审记录（Tiptap v3 + DOMPurify、`@xyflow/svelte`、`write-excel-file`、`@unovis/svelte`、`@number-flow/svelte`、`jsdom`）；§17 现状同步为 M2 已完成、M3–M4 未开始 |
| 2026-12-16 | 阶段三（下）M3（偏好设置九项、多标签页与 `mount()` 实例池保活、DataTable 列设置 10 页、命令面板与拼音检索、路由过渡 9 预设）完成实现并通过本地七门禁：§4.7 / §17 等现状表述同步为 M2、M3 已实现并通过本地门禁与文档回写、M4 未开始；M3 未新增第三方依赖（标签/列设置拖拽用原生 HTML5 DnD，保活用 Svelte 5 `mount()`/`unmount()`）；`feature-matrix.md` M3 5 行 + 回归测试行登记 🔧（累计 29 项待上线转 ✅） |
| 2026-12-17 | Svelte 阶段三补收尾：两处键盘排序对齐 React（标签栏与 DataTable 列设置；空格 / 回车拾起、方向键移动、空格 / 回车放下、Esc 取消还原且列设置 Popover 不关闭）；Playground 10 路由落地（8 页演示 + 2 页不支持提示，保留菜单与路径，不改语言包 JSON）；按方案 B 新增 `motion@13.2.0`、`prismjs@1.30.0`、dev `@types/prismjs@1.26.6`（§7.3 依赖评审）；功能矩阵 Playground 行转 🔧、30 项口径、单测 23 文件 163 用例；本地七门禁、svelte-autofixer（40 文件 issues 0）与 GUI / Playwright 冒烟通过；§2 / §4.7 / §10 / §13 / §14.1 / §15 / §16 / §17 现状同步为 30 项可适用功能待上线，上线后 Playground 转 ✅ 并保留跳过备注 |
| 2026-12-18 | Svelte Playground 接入 `theme-switch-animation@0.8.0`：§7.3 追加依赖评审（0.8.0 提供 `theme-switch-animation/svelte` 适配；受控接入既有 `designTheme` store；`pnpm-workspace.yaml` 临时放行）；`/playground/theme-switch-animation` 由不支持提示页改为演示页，Playground 口径改为 9 页演示 + 1 页不支持提示（仅 `react-okr-tree`）；§14.1 / §17 等现状表述同步；`check` / ESLint / `format:check` / `check-locales` / `test` 23 文件 163 用例 / `svelte-autofixer` / `build` 与 Playwright 冒烟通过；未提交、未 push、M4-4 待授权 |
| 2026-12-16 | 阶段三（下）M4 收尾、第二阶段验收修复与文档口径统一：M4-1 演示场 ⬜、M4-2 文档与全仓现状复核、M4-3 上线配置核对完成；按验收报告修复 P0/P1（多标签 effect 自循环、命令面板搜索/onSelect、公告编辑串数据、KeepAlive glob 与 QueryClient 上下文、公告详情名单竞态、我的公告搜索清空、通讯录 URL 竞态、Dashboard Tooltip、主题属性避开 Unovis 暗色选择器、组织排序校验、图谱节点裁切、移动端搜索、标签栏滚轮、登出状态清理等）并补 command-model 单测（19 文件 152 用例）；§2 / §4.7 / §10 / §13 / §14.1 / §15 / §16 / §17 现状统一为 M0–M4 已实现并完成验收修复、待 M4-4 合入上线（功能矩阵 29 项可适用 🔧、演示场 ⬜） |
| 2026-12-18 | Svelte 首次上线完成后的文档审计与现状同步：§7.2 / §11 认证数据流与「五个前端」口径补齐 Svelte；§12.1 前端部署架构补 Svelte（EdgeOne、`svelte-release`、Node 24.18.0、SPA fallback `index.html`）；§17 定位补 Svelte；§4.7 / §17 上线状态同步为已上线、30 项 ✅；`ui-spec.md` Dashboard / Playground 行状态改「五个前端」；`launch-runbook.md` §7 收官表补 svelte 行、§0.5 / §8.2 初始化说明标注已完成；`mechanisms.md` 文档站导出页数口径与 §60 验证记录同步；官网落地页 Svelte 描述收敛至与其他端一致并同步上线状态 |
| 2026-12-18 | 全端 `theme-switch-animation` 统一升级 `0.8.0`：React / Next / Vue / Nuxt / Website 五端 `0.6.1 → 0.8.0`（Svelte 原已 0.8.0），`pnpm-workspace.yaml` 临时放行名单由 `@0.6.1` 更新为 `@0.8.0` 并重装更新 lockfile；§7.3 追加依赖记录；`mechanisms.md` §65 修正 0.8.0 变更口径 |
| 2026-12-18 | Dependabot 安全告警聚合修复（9 条）：六端 `semver` 收敛 `6.3.2 / 7.8.6`；`vite` 抬至 `8.3.8`（nest / next）与 `8.2.6`（nuxt 8.2.x override）；仅改 `pnpm-workspace.yaml` overrides 与 lockfile，无源码 / 契约 / UI 变更 |
| 2026-12-30 | Dependabot 安全告警聚合修复（17 条）与 4 个安全 PR 收敛：`es-toolkit` 1.54.0（react / next / nuxt，覆盖 PR #48–#50）、`postcss-selector-parser` 7.2.1（vue / nuxt，覆盖 PR #51）、`node-forge` 1.5.0 与 `tar` 8.1.9（nuxt）；Java 端 `jjwt-impl` 告警（test-only、无修复版本）按 `not_used` dismiss；仅改 `pnpm-workspace.yaml` overrides 与 lockfile，无源码 / 契约 / UI 变更 |
| 2026-12-30 | 全端 `theme-switch-animation` 统一升级 `0.9.0`：React / Vue / Next / Nuxt / Svelte / Website 六端 `0.8.0 → 0.9.0`（精确锁版），§7.3 追加依赖评审；仅改 package.json 与 lockfile，无源码 / 契约 / UI 变更；六端 lint / test / typecheck / build / frozen-lockfile 通过 |
| 2026-12-31 | Dependabot 45 条 npm 告警聚合修复与契约版本副本刷新：七端 `minimatch` 抬 `11.0.25`、六端 `js-yaml` 抬 `4.3.3`、七端 `@isaacs/nonrecursive-glob-match` 抬 `1.1.14`，`glob` 抬 `15.0.14`（nest / nuxt / vue）、`ws` 抬 `8.23.4` 与 `tar` 抬 `8.2.1`（nuxt）；`main.ts` `setVersion` 与 `AGENTS.md` / `GLOSSARY.md` / `README` / `launch-runbook.md` / `tests/README.md` / 文档站同步至契约 `v1.14.13`；`openapi.yaml`、Schema、路径与业务代码零变更 |
| 2026-12-31 | 全端 `theme-switch-animation` 统一升级 `0.9.1`：六端 `0.9.0 → 0.9.1`（精确锁版），§7.3 追加依赖记录；六端 `pnpm-workspace.yaml` 临时加入 `minimumReleaseAgeExclude: theme-switch-animation@0.9.1`（不足 24h，到期后删除）；仅改 package.json / lockfile / workspace 配置，无源码 / 契约 / UI 变更 |
