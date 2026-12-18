# shadcn-svelte 组件使用指引（Svelte 端）

> 本文档是 Svelte 端使用 **shadcn-svelte** 的操作性指引；硬性规则真源见 [`AGENTS.md`](../AGENTS.md) §22。
> API 事实来源：shadcn-svelte 官方文档 https://shadcn-svelte.com/docs 与 Svelte / SvelteKit 官方文档 https://svelte.dev/docs 。**禁止凭记忆或猜测使用 Svelte / SvelteKit / shadcn-svelte API**，动手前必须查官方文档或已安装 Skill（见 §7）。
> UI 对齐基准：React 端（页面结构 / 交互行为）；组件视觉直接使用 shadcn-svelte 默认风格。
> **状态**：Svelte 端于 2026-12-13 决策新增；**M0 工程基建已完成自检（2026-12-15）并通过验收修复（2026-12-16）**，§8 的 13 项实测已回写结论，反直觉项见 `mechanisms.md` §59 / §61；**M1（认证 / 我的账户 / 六模块）已实现并通过本地自检与验收修复（2026-12-16）**，补充见 §8.1 / §8.2；**M2（组织中心 / 公告 / Dashboard）已实现并通过本地七门禁与文档回写（2026-12-16，10/10）**，补充见 §8.3；**M3（偏好 / 多标签 / 列设置 / 命令面板 / 路由过渡）已实现并通过本地七门禁与文档回写（2026-12-16，6/6）**，补充见 §8.4；**M4 文档收尾与上线配置核对完成（M4-2 文档与全仓现状复核、M4-3 上线配置核对，2026-12-16）**，并完成第二阶段验收修复（见 §8.5）；**2026-12-17 完成补收尾：两处键盘排序对齐 React、Playground 10 路由（9 页演示 + 1 页不支持提示；2026-12-18 接入 theme-switch-animation 0.8.0 的 Svelte 适配，仅 react-okr-tree 为提示页）移植并通过本地七门禁、svelte-autofixer 与 GUI / Playwright 冒烟（见 §8.8）**；阶段三（上）+（下）同分支 `feat/svelte-frontend` 已全部完成，30 项可适用功能 🔧（含 Playground），一次验收、一次合入 `main`、一次部署上线待用户授权（M4-4），上线后 Playground 转 ✅ 并保留跳过备注。§1–§7 是已核实的选型与官方事实（除标注外版本号为实际安装锁定版本）。

---

## 1. 运行形态：SvelteKit 的 SPA 模式

Svelte 端是纯前端，不写第四个后端。用 SvelteKit 而不是纯 Vite，原因在路由：`@tanstack/svelte-router` 在 npm 上不存在，纯 Vite 下只剩 hash 路由的 `svelte-spa-router` 还在维护（`svelte-routing`、`svelte-navigator` 已停更），而 Admin 骨架依赖 history 路由、动态菜单路由、守卫与路由过渡。

SvelteKit 官方的 SPA 模式（https://svelte.dev/docs/kit/single-page-apps ）：

- 适配器用 `@sveltejs/adapter-static`，配置 `fallback`；官方建议不要用 `index.html` 作 fallback 名，以免与预渲染冲突。
- 根 `+layout` 导出 `export const ssr = false;`。
- 前提：仓库里不能有任何 `+page.server.ts`、`+layout.server.ts`、`+server.ts`。
- SvelteKit 3 起 `svelte.config.js` 不再支持，配置写在 `vite.config.js`。

后端：默认连接 NestJS API（2026-12-13 用户确认），API 地址经构建期公开环境变量配置。**写法与 React / Vue 的 `VITE_*` 不同**：SvelteKit 3 用 `src/env.ts` 里导出的 `defineEnvVars({ ... })` 声明变量，`public: true` 表示可被浏览器代码访问、`static: true` 表示构建期内联，`schema` 可选（Standard Schema 或返回值的函数，校验失败则启动或构建失败）；业务代码从 `$app/env/public` 导入。官方把 `$env/*` 系列模块标为 **SvelteKit 3 已废弃、SvelteKit 4 移除**，不得使用。变量命名约定见 [`plan-java-svelte.md`](plan-java-svelte.md) §10 第 18 项（已确认）。

部署形态与 React / Vue 相同（静态 SPA，线上域名 `svelte.better-admin.cc`，随阶段三整体验收合入 `main` 后首次上线，当前待上线），深链回退规则见 `AGENTS.md` §17 与 `launch-runbook.md` §8。

## 2. 组件优先级（硬性）

规则见 `AGENTS.md` §22。可检查标准：

1. 业务页面中出现的基础控件必须能对应到 shadcn-svelte 组件，或「注释说明了原因的项目级自定义组件」。
2. 引入任何第三方 Svelte 组件（含无头库）前，必须有评审记录；未记录视为违规。
3. **禁止引入** Skeleton、Melt、Flowbite Svelte、daisyUI 等替代 UI 库。

## 3. 拷入组件的纪律

shadcn-svelte 以源码形式提供组件：每个组件一个文件夹，多部件组件拆成多个文件并由 `index.ts` 汇出（官方安装文档）。

- **落点**：`src/lib/components/ui/<name>/`。**导入别名**：SvelteKit 3 的官方别名是 `#lib`——`npx sv create` 脚手架会在 `package.json` 的 `imports` 里声明 `"#lib": "./src/lib/index.js"` 与 `"#lib/*": "./src/lib/*"`（借 Node 的子路径导入，Vite 与 TypeScript 原生解析）；官方把 `$lib` 标为旧别名。shadcn-svelte 的文档与 Skill 示例仍写 `$lib`，其 CLI 能否直接配成 `#lib`（`init` 的 `--ui-alias`）在 M0 实测（§8 第 1 项），实测前以 `#lib` 为默认。
- **添加与覆盖只走 CLI**：`npx shadcn-svelte@latest add <component> --no-deps-install`（只拷源码不装依赖，执行后检查 `package.json` 并还原无关版本改动）；覆盖已有文件用 `-o, --overwrite`。CLI 提供 `init`、`add`、`apply`、`registry build`、`update` 子命令，已有组件批量更新用 `update`。
- **导入约定**（`shadcn-svelte` Skill；示例里的 `$lib` 按本项目实际别名替换）：多部件组件用命名空间导入，如 `import * as Dialog from "#lib/components/ui/dialog"` 后 `Dialog.Content`；单组件文件夹用具名导入，如 `import { Button } from "#lib/components/ui/button"`。以 `components.json` 的别名为准，不硬编码路径。
- **修改**：业务代码在拷入件之外拼装，不改拷入件；确需修改的在文件头注释写明改了什么、为什么，便于下次覆盖时合并。

## 4. 常用组件映射表（Better Admin 场景 → shadcn-svelte）

组件名来自官方文档与 `shadcn-svelte` Skill；props / slots 细节以官方各组件页为准，「要点」列在 M0 逐个补全。

| 场景 | 组件 | 已核实的要点 |
| --- | --- | --- |
| 侧边栏 | `Sidebar.Provider` / `Sidebar.Root` / `Sidebar.Header` / `Sidebar.Content` / `Sidebar.Group` / `Sidebar.Footer` / `Sidebar.Trigger` | `collapsible` 可选 `offcanvas` / `icon` / `none`；`bind:open` 受控；移动端有 `openMobile` / `isMobile`；常量 `SIDEBAR_COOKIE_NAME` |
| 按钮 / 输入 / 文本域 | `Button` / `Input` / `Textarea` | `Button` 没有 loading 态，用 `Spinner` + `disabled` 组合；`Button` 内图标统一 `data-icon="inline-start"` / `inline-end"`，不写死 `size-*`（图标尺寸由 Button 变体控制）；加载中 `Spinner` 同理 |
| 按钮组 / 滑块 | `ToggleGroup` / `Slider` | 单选或多选的按钮组用 `ToggleGroup.Root` + `ToggleGroup.Item`，不再用裸 `Button` + `aria-pressed`；滑块用 `Slider`（`type="single"` 时 `value` 为数字） |
| 弹窗 / 确认 / 抽屉 | `Dialog` / `AlertDialog` / `Sheet` / `Drawer` | 四者都必须有 Title（视觉隐藏用 `class="sr-only"`）；受控开合用根节点 `bind:open`；长内容固定头尾：Dialog 的 `Content` 加 `max-h-[90vh] grid-rows-[auto_minmax(0,1fr)_auto]`，仅中间内容区加 `-mx-4 flex min-h-0 flex-col gap-4 overflow-y-auto px-4 no-scrollbar`；Sheet 用 vendor `ScrollArea.Root class="min-h-0 flex-1"` 包滚动区 |
| 下拉菜单 / 选择 | `DropdownMenu` / `Select` | Item 放在各自的 Group 内 |
| 命令面板 | `Command` | Item 放在 `Command.Group` 内 |
| 表单布局 | `Field`（`Field.FieldGroup` / `Field.Field` / `Field.FieldLabel`） | 表单不用裸 `div` + `space-y-*`：整个表单/分组用 `Field.FieldGroup`，每个字段用 `Field.Field`，标签统一 `Field.FieldLabel`；校验态走 `data-invalid` + `aria-invalid`（两者同时给到控件）；自定义字段组件根为 `Field.Field`，由调用方放在 `FieldGroup` 内 |
| 输入组 | `InputGroup` | 用 `InputGroup.Input` / `InputGroup.Textarea`，不用裸 `Input` |
| 日期选择 | `Popover` + `Calendar`（官方 Date Picker 无独立根组件） | 表单值 `YYYY-MM-DD` 经 `parseDate` / `DateValue.toString()` 桥接；`Calendar` 的 `locale` 必须显式传当前语言（vendor wrapper 默认 `en-US`）；`captionLayout="dropdown"` 提供月份 / 年份下拉；选中后手动关闭弹层，可空字段在弹层底部放 `Button` 清除 |
| 卡片 / 标签页 | `Card` / `Tabs` | 用完整的 `Card.Header` / `Title` / `Description` / `Content` / `Footer`（不展示标题的内容卡用 `sr-only` 补 `Card.Header` + `Card.Title`）；`Tabs.Trigger` 必须在 `Tabs.List` 内 |
| 提示 / 空态 / 加载 | `Alert` / `Empty` / `Skeleton` / `Spinner` / `Separator` | 提示块用 `Alert`、空态（含错误占位）用 `Empty`，不手写带样式的 `div`；加载占位用 `Skeleton`，不用手写 `animate-pulse`；分隔用 `Separator` |
| Toast | Sonner 组件 + `svelte-sonner` 的 `toast()` | 官方约定，不另引 toast 库 |
| 徽标 / 头像 / 复选 | `Badge` / `Avatar` / `Checkbox` | `Avatar` 必须带 `Avatar.Fallback` |
| 图表 | `Chart`（依赖 `layerchart`） | **不采用**，见 §6 |
| 图标 | `@lucide/svelte` | 官方安装文档的图标库 |

## 5. 与 React（HeroUI）、Vue（Nuxt UI）组件对照表

前两列沿用 `nuxt-ui-guide.md` §5；Svelte 列只填已核实的组件名。

| 能力 | React 端（HeroUI） | Vue 端（Nuxt UI） | Svelte 端（shadcn-svelte） |
| --- | --- | --- | --- |
| 按钮 | `Button` | `UButton` | `Button` |
| 输入 | `TextField` + `InputGroup` | `UInput` | `Input` / `InputGroup` |
| 下拉 / 选择 | `Dropdown` / `Select` | `UDropdownMenu` / `USelect` | `DropdownMenu` / `Select` |
| 开关 | `Switch` | `USwitch` | `Switch` |
| 日期选择 | `DatePicker` + `DateField` + `Calendar` | `UInputDate` / `UCalendar` | `Popover` + `Calendar` |
| 弹窗 | `Modal` | `UModal` | `Dialog` / `AlertDialog` |
| 抽屉 | `Drawer` | `UDrawer` / `USlideover` | `Sheet` / `Drawer` |
| 标签页 / 卡片 | `Tabs` / `Card` | `UTabs` / `UCard` | `Tabs` / `Card` |
| Toast | `toast`（react-aria） | `useToast()` | `svelte-sonner` 的 `toast()` |
| 命令面板 | 自研 | `UDashboardSearch` / `UCommandPalette` | `Command` |
| 侧边栏 | HeroUI 双栏 + 自研导航 | `UDashboardSidebar` | `Sidebar.*` |
| 浮层开合状态 | `useOverlayState()` | 组件 `v-model:open` | 根节点 `bind:open` |

Switch 与日期选择控件已补入本表。

## 6. 配套选型与依据

shadcn-svelte 只覆盖基础组件，其余能力的选型如下（版本号为 2026-12-13 的 npm registry `latest`，例外在行内单独注明；实际安装按 `AGENTS.md` §15 锁版本）。

| 能力 | 选型 | 版本 | 依据 | 状态 |
| --- | --- | --- | --- | --- |
| 路由 | SvelteKit 内置 | `@sveltejs/kit` 3.5.2 | 见 §1 | 已定（M0 安装） |
| 服务端状态 | `@tanstack/svelte-query` | 5.90.2（**不是** `latest`） | 其余前端用的都是 TanStack Query 5.x，这里取 5.x 线的最新版以保持同一大版本；registry 的 `latest` 已是 6.4.10，不采用 | 已定（M0 安装） |
| 表格 | `@tanstack/svelte-table` | 9.3.2 | 与 React 端 `react-table` 同为 v9；v9 API 为 `createTable` + `tableFeatures` + `FlexRender`（与 v8 不同，包内 `skills/` 有官方迁移文档） | 已定（M0 安装；M1-4 落地） |
| 图表 | `@unovis/svelte` + `@unovis/ts` | 1.8.1 / 1.8.1 | 与 Vue 端 `@unovis/vue` 同版本同引擎，Dashboard 两图口径一致；需显式容器高度、CSS 变量覆盖暗色 token | 已定（M2 安装并落地） |
| 富文本编辑 | `@tiptap/core` + `@tiptap/starter-kit` + `@tiptap/pm` | 3.34.0 | 框架无关核心 + 原生 Svelte 5 编辑器组件包装（无官方 Svelte 绑定；与 Vue 端 Tiptap 同源）；渲染前用 `dompurify` 3.5.0 消毒 | 已定（M2 安装并落地） |
| 架构图谱 | `@xyflow/svelte` | 2.1.0 | 对齐 Vue 端 `@vue-flow/core` 的节点 / 平移 / 缩放 / Fit View 能力；树布局自实现（`org-chart-layout.ts`），不引 d3-hierarchy | 已定（M2 安装并落地） |
| Excel 导出 | `write-excel-file` | 4.1.1 | 与 React / Vue 端同库；浏览器入口 `write-excel-file/browser` 动态 import | 已定（M2 安装并落地） |
| 数字滚动 | `@number-flow/svelte` | 0.4.2 | 与 React 端 `@number-flow/react` 等价；Playground 的 count-to 演示继续复用 | 已定（M2 安装并落地） |
| Playground 动画 | `motion`（vanilla） | 13.2.0 | 用户确认方案 B；与 React 端 `motion` 同源（vanilla `animate` / `spring` / `inView`），用于 code-block 复制图标、animated-counter 滚轮、grid-reveal 说明条、github-activity tooltip、loaders spinner；不引 Svelte 绑定，保留 CSS 等效动画 | 已定（M4 补收尾安装并落地） |
| 代码高亮 | `prismjs` + dev `@types/prismjs` | 1.30.0 / 1.26.6 | 与 React / Vue 同源代码高亮，按语言动态加载 `prismjs/components/*`；Svelte 端自建 `src/prismjs-components.d.ts` 模块声明 | 已定（M4 补收尾安装并落地） |
| 主题切换动画 | `theme-switch-animation` | 0.8.0（精确） | 2026-12-18 依赖评审：提供 `theme-switch-animation/svelte` 适配（`createThemeAnimation` action + readable store，支持受控模式）；用于 `/playground/theme-switch-animation`，受控接入既有 `designTheme` store（`isDark` getter + `onChange` 调 `applyThemeModeInstant`）；发布不足 24h，`pnpm-workspace.yaml` 临时放行 | 已定（2026-12-18 安装并接入） |
| 测试 DOM 环境 | `jsdom`（dev） | 30.0.1 | 仅 `sanitize.test.ts` 的 `@vitest-environment jsdom` 使用 | 已定（M2 安装） |
| 图标 | `@lucide/svelte` | 1.91.0 | 官方安装文档的图标库 | 已定（M0 安装） |
| i18n | `i18next` | 27.2.12 | 框架无关，语言包格式与 React / Next 一致，可复用同步脚本 | 已定（M0 安装；响应式封装 §8 #5） |
| Toast | `svelte-sonner` | 1.2.3 | `shadcn-svelte` Skill 的约定 | 已定（M0 安装） |
| 表单校验 | **Zod 4 + shadcn-svelte `Field`**（不引入 `sveltekit-superforms`） | `zod` 4.6.7 | `sveltekit-superforms` 面向 SvelteKit form actions / 服务端校验与渐进增强，本端纯 SPA 没有服务端承载点；Zod 4 已在 `password-validation` 使用，`Field` 自带 `data-invalid` / `aria-invalid` / `Field.Error` 校验态（登录页已用） | 已定稿（M0，§8 #3） |
| 暗色模式切换 | `mode-watcher` | 1.1.0 | 官方只约定 `.dark` 类（`:root` 浅色、`.dark` 深色）；`ModeWatcher` 挂根布局，`userPrefersMode` / `setMode` 管 system / light / dark 三态 | 已定稿（M0，§8 #4） |
| 图表（备选） | shadcn-svelte `Chart`（`layerchart`） | 2.16.0 | 会引入第二套图表引擎 | 不采用 |

## 7. Skill 环境

三个 Skill 已装于**项目级** `.agents/skills/`；验证命令：`npx skills ls`。

| Skill | 来源 | 用途 |
| --- | --- | --- |
| `svelte-core-bestpractices` | Svelte 官方 `sveltejs/ai-tools` | Svelte 5 runes 最佳实践；写 `.svelte` / `.svelte.ts` 前先读，按任务加载 reference |
| `svelte-code-writer` | Svelte 官方 `sveltejs/ai-tools` | `npx @sveltejs/mcp list-sections` 列文档章节、`get-documentation` 取官方文档、`svelte-autofixer` 检查代码 |
| `shadcn-svelte` | `huntabyte/shadcn-svelte` | 组件添加、导入约定与强制规则（样式、表单、组合） |

- Skill 用法与官方文档冲突时以官方文档和项目安装版本为准。
- `svelte-code-writer` 建议在 `svelte-file-editor` 子代理里执行，本项目没有这个子代理，直接在会话里跑即可。

## 8. M0 实测清单与结论（13 项，2026-12-15 回写）

| # | 事项 | 结论 | 证据 |
| --- | --- | --- | --- |
| 1 | `shadcn-svelte` CLI 在 SvelteKit 3 下初始化 | **可行** | `components.json` 的 `aliases`（components / utils / ui / hooks / lib）全部配成 `#lib` 后，CLI 拷入的组件内部统一 `#lib/utils.js` 导入，`pnpm check`（svelte-check）0 error；`vite.config.ts` 形式可用（无 `svelte.config.js`） |
| 2 | SPA 模式构建 | **可行** | `@sveltejs/adapter-static` 配 `fallback: '200.html'`；`vite build` 产物含 `build/200.html`；`vite preview`（4175）访问 `/settings/users`、`/403`、`/does-not-exist` 均 200 返回同一 shell；`src` 下无 `+server.ts` / `*.server.*` |
| 3 | 表单校验方案 | **回退定稿：Zod 4 + `Field`**（不引入 `sveltekit-superforms`） | `sveltekit-superforms` 面向 SvelteKit form actions 与服务端校验（渐进增强），本端 `ssr = false` 纯 SPA 没有服务端承载点；`zod@4.6.7` 已在 `password-validation` 使用，登录页用 `Field` + `data-invalid` / `aria-invalid` + `Field.Error` 手工校验已跑通；登记 `requirements.md` §7.3 |
| 4 | 暗色模式切换器 | **可行，定稿 `mode-watcher@1.1.0`** | 根布局挂 `<ModeWatcher />`，`userPrefersMode.current` 读 system / light / dark，`setMode()` 切换 `.dark`；浏览器实测切深色后 `document.documentElement.classList` 含 `dark`，刷新后保持；登记 `requirements.md` §7.3 |
| 5 | `i18next` 响应式封装 + 语言包同步 | **可行** | `reactive.svelte.ts` 监听 `languageChanged` 递增 `$state.version`，`t()` 读版本建立响应依赖——浏览器实测中英切换后 `h1` 与 `document.title` 即时更新、刷新后保持；七个命名空间扁平合并（`keySeparator: false` 兼容组键与子键共存）；`sync-locales.mjs` 直接复制 React 语言包（i18next 同格式，无需 `@` 转义），`check-locales.mjs` 14 文件一致 |
| 6 | 命令面板中文搜索 | **可行（拼音需 `keywords`）** | bits-ui 2.20.0 `Command` 默认过滤 `computeCommandScore`：中文按字符匹配，实测「用户」→「用户管理」0.99、「管理」→「用户管理」0.17（>0 即命中）；纯拼音 `"yh"` 不命中，但 `Command.Item` 的 `keywords` 拼入评分字符串，传 `['yh','yonghu']` 后 `"yh"`→0.891、`"yonghu"`→0.9；M3 实现给菜单项加拼音 keywords 表 |
| 7 | 页面保活（多标签页） | **可行，方案定稿：`mount()` 实例池**（无框架原语） | Svelte 5 官方命令式 API `mount()` / `unmount()`（官方文档 svelte/imperative-component-api）可把页面组件挂到独立容器并保留状态；M3 将内容区改为标签页实例池——每标签 `mount(页面组件, { target: 独立容器 })`，切换只切显隐、关闭才 `unmount()`，SvelteKit 仍负责 URL / 守卫 / 标题；注意 `$app/state` 的 `page` 是全局的，保活页内路由参数需自持快照（M3 处理）。论证见 `mechanisms.md` §59 |
| 8 | 路由过渡动画 | **可行** | 官方文档已核实 `onNavigate` 回调返回 Promise 时 SvelteKit 等其完成、可配合 `document.startViewTransition`；`app-root.svelte` 已落基础编排（不支持 `startViewTransition` 或 `prefers-reduced-motion: reduce` 时直接返回、导航正常）；9 预设 / 3 档速度在 M3 以 `<html data-rt-*>` + CSS 自定义属性映射到 `::view-transition-*`（与 React `route-transitions.css` 同口径），由偏好设置驱动 |
| 9 | DataTable 对接 `@tanstack/svelte-table` | **可行** | 已安装 9.3.2（v9）：导出 `createTable` / `tableFeatures` / `FlexRender` / `createTableHook`，`table-core` 9.3.1 提供 row-sorting / row-pagination / row-selection 特性；headless 模型与 shadcn `Table` 组合件配合，列显隐在 M3 接列设置；v9 API 与 v8 不同，以包内 `skills/` 文档为准（M1-4 落地） |
| 10 | 偏好设置九项 | **可行** | 九项都可落到现有机制：主题色 / Black → 运行时覆盖 `--primary` 等 CSS 变量；圆角 4 档 → `--radius`；模式 → mode-watcher；色彩模式 → `<html data-*>` + CSS filter；动画方向 / 路由动画 / 速度 → `data-rt-*` + CSS；多标签显隐与重置 → 偏好开关与清理；持久化沿用 React 端 localStorage key（M3 落地并逐项核对） |
| 11 | 演示场依赖 | **方案 B（2026-12-17 已完成；2026-12-18 更新）** | `react-okr-tree` / `vue3-okr-tree` 无 Svelte 版；`theme-switch-animation` 于 0.8.0 提供 `theme-switch-animation/svelte` 适配并已接入，当前 10 路由为 9 页按 React 基准演示 + 1 页不支持提示（仅 `react-okr-tree`，展示 Svelte 本地「不支持 Svelte」提示，保留菜单与路径）；功能矩阵 Playground 行上线后转 ✅ 并保留 `react-okr-tree` 跳过备注 |
| 12 | 公开环境变量 | **可行** | `src/env.ts` 用 `defineEnvVars` 声明 5 个 `public: true, static: true` 变量（无前缀，AGENTS §9 的 Svelte 例外），业务经 `#lib/env.js` 从 `$app/env/public` 读取；`vite build` 产物 chunk 中确认内联 `http://localhost:3000/api` 字面量；未传时回退默认值并打印 `[env] ... 未设置，使用默认值：...` |
| 13 | 本地开发端口 + Nest CORS + 文档端口表 | **可行 / 已落地** | `vite.config.ts` `server.port: 5175` / `preview.port: 4175` 均 `strictPort`；Nest `main.ts` 内置白名单追加 `http://localhost:5175` 与 `https://svelte.better-admin.cc`；`apps/nest/.env.example` 注释补 5175 / 3100 与 svelte 域名；文档站「快速开始」端口表与「四端」现状表述随 M1-12 首发文档批量同步 |

## 8.1 M1 实现补充（2026-12-15）

- **头像裁剪（项目级自定义组件，无新增依赖）**：复核 React 端 `features/account/crop-image.ts` 的 Canvas 变换与 256×256 WebP 输出逻辑后，Svelte 端因没有 `react-easy-crop` 的等价绑定，不引入裁剪库——`features/account/avatar-crop-dialog.svelte` 用原生 Pointer Events 实现拖拽平移 + 缩放（1–3×）+ 90° 旋转，`crop-image.ts` 与预览共用同一套变换公式，最终 `canvas.toBlob('image/webp', 0.9)`（不支持的浏览器回退 PNG，后端两种类型均接受）；上传走 multipart 字段 `file`，`AVATAR_*` 错误映射本地化。
- **DataTable 基础组合件（`@tanstack/svelte-table` v9）**：`features` 抽到 `components/common/data-table/table-types.ts`（`appTableFeatures`），页面用 `createTable({ features, get columns() { … } })` 以 getter 暴露响应式列定义，配 shadcn `Table` 渲染；分页 / 行选择 / 搜索 / 排序态由 `DataTable` 子组件拆分；列表页共用的 query/store 语义在 `lib/list/use-list-query.svelte.ts` + `create-list-store.svelte.ts`（含分页/搜索/排序/选择的单测）。
- **表单与校验**：延续 M0 定稿的 Zod 4 + `Field`；新增 `components/common/` 项目级件：`password-field` / `password-strength` / `tag-input` / `confirm-dialog` / `dept-tree-select` / `sort-field` 等，均注释了「项目级自定义组件」的原因。
- **Toast / 错误本地化**：`svelte-sonner` 的 `toast.error()` 承接 API 错误；各模块 `get*ErrorMessage()` 按契约错误码映射到 `errors.*`，与 React 端 locale key 对齐（`DEMO_READONLY` 走 `errors.api.demoReadonly`）。
- **SvelteKit 3 导航 API**：`goto(..., { replace: true })`——`replaceState` 是旧写法，本项目已修正（详见 `mechanisms.md` §60）。
- **M1 新增拷入件**：`Switch` / `Tooltip` / `Popover` / `Collapsible` / `Breadcrumb` / `ScrollArea` / `InputGroup` / `Label` / `Command` 等（均经 CLI 添加，保持 vendor 纪律）。

## 8.2 验收修复补充（2026-12-16）

- **vendor 件唯一改动（关闭按钮可访问名本地化）**：`ui/dialog/dialog-content.svelte` 与 `ui/sheet/sheet-content.svelte` 新增可选 prop `closeLabel`（默认 `'Close'`），右上角关闭按钮的 `sr-only` 文本由业务侧传 `t('common.close')`；两文件头已按 AGENTS §22 注明「改了什么、为什么」。其余 vendor 件零改动。
- **表单弹窗禁用 ESC / 点遮罩关闭**：业务侧在 `Dialog.Content` 透传 `onEscapeKeydown={(event: KeyboardEvent) => event.preventDefault()}` 与 `onInteractOutside={(event: PointerEvent) => event.preventDefault()}`（bits-ui 2.20 在 `EscapeLayer` / `DismissibleLayer` 回调里检测 `defaultPrevented`），对齐 React 表单弹窗；注意回调参数需显式类型标注以过 ESLint `no-unsafe-*`。
- **`Field.Label` 必填星号**：React 端 `isRequired` 的字段在 Svelte 表单对应 `Field.Label` 内追加 `<span class="text-destructive" aria-hidden="true">*</span>`（用户用户名 / 姓名 / 邮箱、角色 code / 名称、菜单 label / i18nKey / icon、字典类型 code / 名称、字典项 value / 显示名）。
- **必填校验与错误展示**：`SortField` 接收 `error` 并在字段下方渲染 `Field.Error`；排序值按 `sortFieldSchema`（0-999 整数）报错 `排序 0–999`；用户邮箱校验改用 `z.email().max(100)` 并保持原值提交（对齐 React 基准，不再 trim）。
- **Prettier 忽略范围**：`.prettierignore` 增加 `src/lib/components/ui/`（vendor）与 `src/lib/i18n/locales/`（sync 复制产物）；业务源码统一执行 `pnpm format`（`format:check` 通过），修复 M1 期间 57 个未格式化业务文件。

## 8.3 M2 实现补充（2026-12-16）

- **公告富文本（Tiptap v3，原生 Svelte 5 组件包装）**：无官方 Svelte 绑定，`features/notice/rich-text-editor.svelte` 在 `$effect` 中命令式创建 `Editor`（`StarterKit` 扩展，工具栏加粗 / 斜体 / 删除线 / 标题 2 / 无序 / 有序 / 引用 / 撤销 / 重做），cleanup 调 `destroy()`；`setContent(html, { emitUpdate: false })` 做外部值同步，避免回环；激活态用 `revision` 计数 + `$derived.by` 读取 `editor.isActive()`。输出与 `{@html}` 渲染统一走 `sanitizeNoticeHtml`（DOMPurify 3.5.0，白名单与 React 端一致），编辑区与渲染共用 `app.css` 的 `.notice-prose` 排版。
- **公告范围多选（项目级自定义组件）**：shadcn-svelte `Select` 仅支持单选，`features/notice/scope-picker.svelte`（Popover + Checkbox 列表 + 本地搜索 + 加载更多）与 `notice-scope-selector.svelte`（Tabs 三页签：组织「└ 」前缀层级多选 / 岗位 / 人员，停用禁选）作为项目级组件实现三粒度并集，共享类型放 `scope-types.ts`（`.svelte` 实例脚本不导出类型）。
- **架构图谱（`@xyflow/svelte` 2.1.0）**：`org-chart.svelte` 承载 `SvelteFlow`（`class="h-full w-full"`，`nodeTypes` 为模块级常量，类型放 `org-chart-types.ts`），`org-chart-view.svelte` 负责 `SvelteSet` 折叠状态 + `filterVisibleTree` 可见树重排；`org-chart-layout.ts` 手写「子树宽度先序分配」紧凑树布局（节点 240×112、同层间距 36、层间 100），默认折叠深度 ≥ 1 的节点；自定义节点卡片 `org-chart-node.svelte` 用语义 token，暗色随 `.dark` 自动生效。
- **通讯录 Excel 导出（`write-excel-file` 4.1.1）**：`features/org/directory-export.ts` 动态 `import('write-excel-file/browser')`，`getSheetData` + 列定义生成工作表；串行分页拉取全部在职 / 全部匹配记录，`total > 10000` 拉取前拦截并 toast 提示；企业级样式（品牌色表头 / 斑马纹 / 状态高亮 / 冻结首行），按钮按 EXPORT 权限位门控并带 loading。
- **Dashboard（Unovis 1.8.1 + NumberFlow 0.4.2）**：`login-trend-chart.svelte`（`VisXYContainer` + `VisArea` + 双 `VisAxis` + `VisCrosshair` + `VisTooltip`）与 `role-distribution-chart.svelte`（`VisSingleContainer` + `VisDonut` + `VisTooltip`）均动态 import 分包；Unovis 样式变量在 `app.css` 的 `.dashboard-trend-chart` / `.dashboard-donut` 语义类内覆盖（其内置暗色选择器不含 `.dark`）；环形图分类色用 `oklch(from var(--primary) ...)` 轮转；KPI 卡 `kpi-card.svelte` 用 `<NumberFlow>` + 内联 SVG sparkline（`$props.id()` 唯一 gradient id）+ 语义色 Badge；`welcome-banner.svelte` 取代 React 的 Chip 为 Badge；`dashboard-page.svelte` 单 query（`staleTime 60_000`）7/30 日 Tabs 本地截取，`viewAll` 按可见菜单过滤，含骨架 / 错误重试 / stagger 入场 / `prefers-reduced-motion` 降级。
- **站点行为与 ESLint 兼容**：`SvelteSet` / `SvelteURLSearchParams`（`svelte/reactivity`）替代组件内可变 `Set` / `URLSearchParams`；`{@html}` 处按行加 `<!-- eslint-disable-next-line svelte/no-at-html-tags -- 原因 -->`；模板内组件回调参数与 snippet 参数显式类型标注；共享数据类型放独立 `.ts`（`scope-types.ts` / `org-chart-types.ts`）；注意组件内不要声明名为 `state` 的变量（svelte2tsx 会把 `$state` 误解析为 store 订阅）。
- **M2 验证（2026-12-16）**：七门禁全绿（lint / check / check-locales / check:api-types / test 14 文件 76 用例 / build / format:check）；`svelte-autofixer` 36 个改动 / 新增组件 issues 0；反直觉项详见 `mechanisms.md` §62。

## 8.4 M3 实现补充（2026-12-16）

- **偏好设置抽屉（`theme-settings-drawer.svelte`）**：`Sheet` 右侧抽屉 + 本地选项数组渲染 9 项（主题色 11 色板网格含随机换色、模式 3、色彩模式 3、方向 4、路由动画 9、速度 3、圆角 4、多标签 `Switch`、重置 `Button destructive`）；主题色块用数据驱动内联 `background-color`（色板 hex 为配置数据，不写死语义 token），其余全用语义类；`Button` 用 `variant` 表达选中态 + `aria-pressed`；重置等待 `designTheme.resetPreferences()` 完成后 `toast.success`。
- **CSS 变量与 `data-*` 落地**：`app.css` 新增 10 个 `html[data-design-theme="<id>"]` 覆写 `--primary`/`--primary-foreground`/`--ring`/`--sidebar-primary`（暗色单独 `.dark` 规则，`uber` 亮黑 / 暗近白）、`html[data-radius]` 覆写 `--radius`、`html[data-color-vision]` 灰度 / SVG 滤镜；`app.html` 内联零尺寸 `<filter id="better-admin-color-weak">`（不能 `display:none`）；主题揭示 `theme-reveal` 与路由 9 预设 keyframes（`--rt-*` 变量、`.route-vt-main { view-transition-name: main-content }`、reduced-motion）同文件收口。
- **多标签与保活组件**：`tags-bar.svelte` 用原生 HTML5 DnD 排序（不引入 dnd-kit / svelte-dnd-action，与组织树拖拽一致）；右键菜单用受控 `DropdownMenu.Root` + 固定在鼠标坐标的 1px 透明 Trigger；`keep-alive-outlet.svelte` / `keep-alive-pane.svelte` 用 Svelte 5 `mount(component, { target, context })` / `unmount()` 管理实例，`import.meta.glob` 解析静态路由组件，隐藏仅切父容器 class；`refreshSeq` 变化经 `{#key}` 重建实例。
- **命令面板（`command-palette.svelte`）**：复用 vendor `Command.Dialog`（`title`/`description` 必须显式本地化，不保留默认英文），`shouldFilter={false}` 由 `command-model.ts` 自过滤（含拼音 keywords 前缀）；`Command.Group` 传 `heading` 与唯一 `value`；主题项图标外包 `aria-hidden` 保证可访问名称精确；Ctrl+K / Cmd+K 全局监听用 `<svelte:window onkeydown>`。
- **列设置（`data-table-view-options.svelte`）**：`Popover` + `Checkbox` + 原生 DnD 列表（行 `role="listitem"` 父容器 `role="list"` 满足 a11y），重置用 WAAPI FLIP（200ms，reduced-motion 跳过）；`DataTableToolbar` 增泛型 `table` 与 `columnSettingKey` props 透传列设置组件。
- **M3 验证（2026-12-16）**：七门禁全绿（lint / check / check-locales / check:api-types / test 18 文件 144 用例 / build / format:check）；23 个改动 / 新增 `.svelte` 文件 `svelte-autofixer` 均 `issues: []`；反直觉项详见 `mechanisms.md` §63。

### 8.5 验收修复补充（2026-12-16，M4 收尾阶段）

- **Svelte 5 effect 自循环**：`(app)/+layout.svelte` 中菜单就绪后的 `tabsStore.pruneTabs` / `syncMeta` 会读写 store 状态；effect 若直接调用会追踪自身写入导致 `effect_update_depth_exceeded`。统一用 `untrack(() => ...)` 包裹外部状态写入，并让 `syncMeta` 只在 title / icon / parentTitle 实际变化时写回。
- **bits-ui Command 搜索与事件名**：`Command.Dialog` 的 `value` 是选中项而非搜索词；搜索词经 `onStateChange={(state) => query = state.search}` 同步。项回调是 `onSelect`（大小写敏感，`onselect` 不触发）。
- **保活 `mount()` 的上下文**：`mount()` 不继承外层 Svelte context；页面依赖 TanStack Query 时需从 `getQueryClientContext()` 取当前 client 并以 `'$$_queryClient'` 键注入 `mount(..., { context })`。`import.meta.glob` 路径不要含 `(app)` 路由组（Vite 会按 glob 扩展语法解析导致零匹配），改为匹配全部 `+page.svelte` 后按包含 `/(app)/` 过滤。保活实例的 pathname 经自定义 context key 注入供 `useMenuPermissions` 等读取。
- **`placeholderData: keepPreviousData` 与编辑回填**：详情/列表 query 启用 `keepPreviousData` 会让切换目标时短暂或持续拿到上一条数据，编辑弹窗需移除 placeholder 或用 `detail.id !== noticeId` guard 防止串数据。
- **主题属性避开 Unovis**：Unovis 内置暗色选择器匹配 `html[data-theme="dark"]` 会覆盖语义 token，设计偏好改用 `data-design-mode`（`.dark` 类仍由 shadcn-svelte/mode-watcher 维护）；深色自定义主题补齐 `--sidebar-primary-foreground`。Tooltip 样式用 `html body .dashboard-chart-tooltip`（暗色 `html.dark body ...`）提高特异度压过 Unovis 运行时注入样式。
- **Unovis Donut Tooltip datum**：Donut 扇区绑定的是 d3 `PieArcDatum` 包装对象，原始切片在 `datum.data`，模板取值需解包。
- **登录页与顶栏对齐 React（用户本地验收修复，2026-12-16）**：`--font-sans` 必须用项目主字体 `'Maple Mono CN', system-ui, Avenir, Helvetica, Arial, sans-serif`（ui-spec §6），不要再引 Inter；登录页背景 / 光晕 / 入场动效平移自 React `sign-in.css`（token 换为 shadcn 语义变量：底纹 `color-mix(in oklch, var(--foreground) 5.5%, transparent)`、光晕用 `var(--primary)`）；语言切换与偏好设置抽屉的浮层触发器用 bits-ui `child` snippet 组合 shadcn `Button variant="ghost" size="icon-sm"`，图标显式 `size-4`，登录页与顶栏统一「语言 + 偏好设置抽屉」（不保留 React 没有的独立主题模式按钮）；**默认色板（`default`）不写 `data-design-theme` 属性，必须把 `:root` / `.dark` 的 `--primary`、`--primary-foreground`、`--ring`、`--sidebar-primary`、`--sidebar-primary-foreground` 设为 React 默认蓝 `oklch(62.04% 0.195 253.83)` / `oklch(99.11% 0 0)`**，否则默认主题会落回 shadcn 中性黑白。
- **偏好设置抽屉对齐 React（2026-12-16）**：各选项按钮改为横向「图标 `size-3.5` + 文字 `truncate`」；每个配置项标题用局部 `pickerLabel` snippet（标题 + `Info` 图标 + `Tooltip.Root delayDuration={150}` 展示 `layout.prefs.*.tooltip`，`aria-label` 为「<标题>说明」），8 项（含「显示多标签页」）统一接入；bits-ui 的 `Tooltip.Root` 必须有 `Tooltip.Provider` 祖先（抽屉内容区自包 `Tooltip.Provider`，否则登录页无 `Sidebar.Provider` 时抛 `Context "Tooltip.Provider" not found`）；主题模式选择器用 `theme-preview.svelte`（平移 React `theme-preview.tsx` 的三态 SVG 预览，`clipPath` id 经 `$props.id()` 唯一化）+ 原生 `sr-only` radio 的预览卡片形态（对齐 React `ThemeModePicker`），其余配置项仍为按钮网格。
- **验证（2026-12-16）**：七门禁全绿（lint / check 0 error 0 warning / check-locales 14 文件 / check:api-types 无 diff / test 19 文件 152 用例 / build / format:check）；新增 `command-model` 8 用例。

### 8.6 用户表单日期选择补充（2026-12-17）

- **入职日期改用 shadcn-svelte Date Picker**：`user-form-dialog.svelte` 入职日期由原生 `<input type="date">` 换成官方 Date Picker 组合（`Popover` + `Calendar`，CLI 新增 vendor `calendar` 组件），`Calendar` 设置 `captionLayout="dropdown"` 支持月份 / 年份下拉；表单字段 `entryDate` 仍是 `YYYY-MM-DD` 字符串，经 `parseDate` / `DateValue.toString()` 与 `DateValue` 双向桥接；`Calendar` 的 `locale` 显式传 `languageStore.language`（vendor wrapper 默认 `en-US`，不传则不随中英文切换）；选中日期后关闭弹层，底部附「清除日期」按钮保留可空字段的清除能力；按钮显示文本用 `DateFormatter(language, { dateStyle: 'medium' })`，跟随语言切换。占位 / 清除文案 `features.users.form.entryDatePlaceholder` / `features.users.form.entryDateClear` 加在 React 源语言包后经 `sync-locales` 同步到 Svelte。
- **验证（2026-12-17）**：七门禁全绿（lint / check 0 error 0 warning / check-locales 14 文件 / check:api-types 无 diff / test 19 文件 152 用例 / build / format:check）；本地 Playwright 验证选择 / 清除 / 提交 payload / 编辑回填定位 / 年月下拉 / 中英文切换均通过，无 console / page error；`svelte-autofixer` `issues: []`。

### 8.7 shadcn-svelte 用法审计修复补充（2026-12-17）

- **结构合规**：10 个表单 Dialog 的 `Content` 改为固定头尾网格（`max-h-[90vh] grid-rows-[auto_minmax(0,1fr)_auto]`），仅中间表单区滚动并加 `-mx-4 ... no-scrollbar`；7 个 Sheet 改用 vendor `ScrollArea.Root class="min-h-0 flex-1"` 包滚动区；侧边栏用户区改用 `Separator`。
- **分组与表单**：`Select.Item` / `DropdownMenu.Item` 全部包入各自 `Group`；所有表单与表单弹窗补充外层 `Field.FieldGroup`（内部 grid 容器也改 `Field.FieldGroup`），`Field.Label` 统一为 `Field.FieldLabel`，`Select.Trigger` / `InputGroup.Input` 补齐 `aria-invalid`；4 个自定义字段组件（`dept-tree-select` / `password-field` / `sort-field` / `tag-input`）根为 `Field.Field`，由调用方置于 `FieldGroup` 内（已就地注释）。
- **组件复用**：CLI 新增 vendor `toggle-group`（含 `toggle`）与 `slider`；偏好设置抽屉的主题色板与 5 组选项按钮改 `ToggleGroup.Root` / `ToggleGroup.Item`（单选点击当前项不会置空），头像裁剪缩放改 `Slider`；`error-content` 改用 `Empty.Root/Header/Media/Title/Description/Content`（保留 props 与 `role="alert"`）；标签栏与我的公告加载占位改 `Skeleton`；16 处原生 `<button>` 改 shadcn `Button`；登录页「记住我」改 `Field.Field orientation="horizontal"` + `Checkbox`；`notice-detail-page` 两张内容卡补 `sr-only` 的 `Card.Header` + `Card.Title`。
- **图标与语义色**：`Button` / `ToggleGroup.Item` 内图标去掉写死的 `size-*`，文本按钮内的图标按位置加 `data-icon="inline-start"` / `inline-end"`；加载中 `Spinner` 统一 `<Spinner data-icon="inline-start" />`；`app.css` 新增 `--success` / `--warning`（亮暗两套，色值与 React 端主题对齐），`password-strength` 改用 `bg-warning` / `bg-success` 等语义类。
- **细则**：模板内条件 class 统一用 `cn()`；非浮层 `z-index` 就地注释；`h-0 w-0` 改 `size-0`。
- **合理例外登记**：菜单动态图标映射（`menu-icon.svelte` / `icon-map.ts`）及主题抽屉动态 `OptionIcon` 保留 `size-*`（动态组件仅透传 class）；主题模式 sr-only radio 预览卡保留原生 radio；主题色圆形色块 `ToggleGroup.Item` 保留内联 `background-color`（色板 hex 为配置数据）；头像裁剪遮罩 `bg-black/80` / 网格 `bg-white/30` 为覆盖任意图片的固定半透明色；富文本工具栏 `Button` + `aria-pressed` 直接调用 Tiptap 命令；头像卡隐藏原生 file input 由 `Button` 触发；`welcome-banner`、`dept-tree-panel`、`depts-page` 选中详情、`org-chart-node`、`org-chart-page` 为自定义容器卡 / 图谱节点卡未用 `Card.Header`（均已就地注释）。

### 8.8 Playground 移植与两处键盘排序补充（2026-12-17）

- **Playground 10 路由**：菜单与路径不变，8 页按 React 基准移植——`code-block`（`prismjs` 高亮 + 行号 / 复制 / 高亮行 / 代码主题切换）、`count-to/number-flow`（既有 `@number-flow/svelte` 页补齐）、`count-to/animated-counter`（`motion` spring 滚轮 + Svelte `flip`/`fade` 数字列）、`ai-kit/fluid-orb`（既有 Canvas 引擎）、`ai-kit/grid-reveal`（复用 Canvas 引擎 + `motion` 说明条 + 视口 / KeepAlive 暂停）、`ai-kit/matrix-orb`（既有 Canvas 引擎，类型移至 `types.ts` 避开 `state` / `$state` 命名冲突）、`github-activity`（热力图 + 折叠面板，数据只经 props，静态资源复制到 `static/playground/`）、`loaders`（17 变体，spinner 旋转用 `motion`）；2026-12-18 接入 `theme-switch-animation@0.8.0` 的 `theme-switch-animation/svelte` 适配作为第 9 页演示（`use:` action + 受控 `designTheme` store，options 以稳定 getter 对象懒读，15 类动画 / 5 类 `reverse` 控件对齐 React / Vue；`app.css` 增 `html[data-theme-demo-vt] [data-vt-name]` 摘名使 `main-content` 并入 root 单组）；仅 `okr-tree` 保留菜单与路径，展示共享 `playground-unsupported.svelte`（`Empty`）提示，标题复用菜单 i18n key，说明文案为组件内 zh/en 常量（随 `languageStore.language` 切换，不改语言包 JSON）。
- **两处键盘排序**：`tags-bar.svelte` 与 `data-table-view-options.svelte` 对齐 React dnd-kit 交互——空格 / 回车拾起，方向键移动（标签栏左右、列设置上下），空格 / 回车放下，Esc 取消并还原原位置；列设置 Esc 阻止冒泡，不关闭 Popover；标签栏不越过固定控制台标签；键盘拖起态用 `ring` + 透明度反馈，列设置把手为带 `aria-label` 的 `Button`。
- **验证（2026-12-18）**：本地门禁通过——`check` 0 error 0 warning、改动文件 ESLint、`format:check`、`check-locales` 14 文件一致、`test` 23 文件 163 用例（未新增用例）、`build`；`svelte-autofixer` 覆盖 4 个新增 / 改动 `.svelte` 文件与 `use-demo-theme-animation.svelte.ts` `issues: []`（仅有 `attachment` / `$effect` 建议）；Playwright 冒烟（preview 4175）通过——演示登录后直开 `/playground/theme-switch-animation`，标题与 `theme-switch-animation@0.8.0` 依赖显示、15 张动画卡、卡片与参数区触发深浅色切换、`reverse` 仅在 5 类类型显示（CIRCLE 有 / BLINDS 无）、`/playground/okr-tree` 仍为不支持提示，console / page error 0。
- **合理例外登记**：Playground 的代码块主题色、交通灯色、色板补丁与 `DemoSwatchPicker` 内联背景色属于演示数据 / 第三方视觉复刻，保留内联色值并就地注释；`contribution-grid` 的 tooltip / 指针事件挂在 `role="img"` 根节点；Playground 不支持提示页不做菜单 / 路由过滤，保留菜单可达性。
- **验证（2026-12-17）**：本地七门禁全绿（`lint` / `check` 0 error 0 warning / `format:check` / `check-locales` 14 文件一致 / `check:api-types` 无 diff / `test` 23 文件 163 用例 / `build`）；`svelte-autofixer` 覆盖 40 个改动与新增 `.svelte` 文件 `issues: []`（仅 `$effect` / `attachment` 等建议）；Playwright 冒烟覆盖 10 个 Playground 路由（8 页演示交互 + 2 页提示中英切换）、标签栏与列设置键盘排序（空格 / 回车 / Esc 还原 / 列设置 Popover 保持打开）与命令面板，无 console / page error。

## 9. 变更记录

| 日期 | 版本 | 说明 |
| --- | --- | --- |
| 2026-12-13 | v0.1 | 初版：随 Svelte 端组件库决策（shadcn-svelte）建立；记录运行形态、组件纪律、已核实的选型与 M0 待实测清单。Svelte 端代码尚未开始 |
| 2026-12-13 | v0.2 | 明确后端默认连接 NestJS 与线上域名（§1）；更正 §6 中 `@tanstack/svelte-query` 的版本——取 5.x 线（与其余前端同大版本），不是 registry `latest` 的 6.x |
| 2026-12-13 | v0.3 | 按 Svelte 官方文档工具（`npx @sveltejs/mcp`）取回的原文更正三处过时写法：库目录别名改为 `#lib`（`$lib` 是旧别名，§3）；环境变量改为 `src/env.ts` + `defineEnvVars`（`$env/*` 系列已废弃，§1）；补入路由过渡的官方入口 `onNavigate`（§8 第 8 项）。M0 清单新增第 12、13 项（公开环境变量、本地开发端口） |
| 2026-12-15 | v0.4 | §4 弹窗行「三者」更正为「四者」（该行列了 Dialog / AlertDialog / Sheet / Drawer 四个组件）；其余选型与 M0 清单不变，待 M0 实测后回写 §8 |
| 2026-12-15 | v0.5 | M0 实测结论回写：§8 由「待实测清单」改为 13 项结论与证据（CLI `#lib` 可行、SPA fallback `200.html`、表单定稿 Zod + `Field` 不引 `sveltekit-superforms`、暗色定稿 `mode-watcher`、i18next 响应式桥、命令面板中文评分 + keywords 拼音、保活 `mount()` 实例池方案、路由过渡 `onNavigate` + View Transition、svelte-table v9、偏好九项、演示场默认 ⬜、`defineEnvVars` 内联、5175 端口与 CORS）；§6 选型状态同步定稿与安装版本 |
| 2026-12-15 | v0.6 | 新增 §8.1 M1 实现补充：头像裁剪方案（原生 Pointer Events + Canvas，无新增依赖）、DataTable v9 组合件与列表 query/store、表单/Toast 本地化、SvelteKit 3 `goto` 选项；状态改为 M1 已实现并通过本地自检，待验收与首次上线 |
| 2026-12-16 | v0.7 | 新增 §8.2 验收修复补充：vendor 件 `Dialog` / `Sheet` 增加可选 `closeLabel` 本地化关闭按钮文案；表单弹窗禁用 ESC / 遮罩关闭的透传写法与事件类型；`Field.Label` 必填星号、`SortField` 错误展示、邮箱 z.email 校验；Prettier 忽略 vendor 与语言包并全量格式化业务源码。状态同步为 M0 + M1 已实现并完成验收修复，M2、M3 已实现并通过本地七门禁与文档回写，M4 文档收尾与上线配置核对完成（待合入上线） |
| 2026-12-16 | v0.8 | 新增 §8.3 M2 实现补充（Tiptap v3 原生包装、DOMPurify 消毒、范围多选组件、`@xyflow/svelte` 图谱、`write-excel-file` 导出、Unovis / NumberFlow Dashboard、`SvelteSet` / `SvelteURLSearchParams` 等）；§6 补 Tiptap / DOMPurify / `@xyflow/svelte` / `write-excel-file` / `@number-flow/svelte` / `jsdom` 与 `@unovis/ts` 版本与依据；§1 部署口径改为随阶段三整体上线；状态同步为 M2 已实现并通过本地门禁，M4 文档收尾与上线配置核对完成（待合入上线） |
| 2026-12-16 | v0.9 | 新增 §8.4 M3 实现补充（偏好抽屉九项与 CSS 变量 / `data-*`、多标签 TagsBar 原生 DnD、`mount()` 保活组件、命令面板 `Command.Dialog` 自过滤与本地化、列设置 Popover/FLIP、路由过渡 9 预设 CSS）；状态同步为 M2、M3 已实现并通过本地门禁，M4 未开始 |
| 2026-12-16 | v0.10 | 新增 §8.5 验收修复补充（effect `untrack`、Command 搜索/onSelect、`mount()` 注入 `$$_queryClient`、保活 glob 过滤 `(app)`、编辑回填 guard、主题 `data-design-mode`、Unovis Tooltip/datum 解包、深色 sidebar token）；状态同步为 M0–M4 实现与收尾完成、待 M4-4 合入 / 上线 |
| 2026-12-16 | v0.11 | §8.5 补登录页与顶栏对齐 React 的验收修复（`--font-sans` 改回 Maple Mono CN、登录页格子底纹 / 光晕 / 入场动效、浮层触发器统一 `Button ghost icon-sm`、登录页与顶栏统一「语言 + 偏好设置抽屉」并移除独立主题模式按钮）；补偏好设置抽屉横向选项按钮 + 标题 Tooltip 说明（需 `Tooltip.Provider`） |
| 2026-12-17 | v0.12 | 新增 §8.6 用户表单入职日期改用 shadcn-svelte Date Picker（`Popover` + `Calendar` 组合，CLI 新增 vendor `calendar`；`Calendar` 的 `locale` 显式传当前语言）；§4 / §5 补日期选择与 `Switch` 对照 |
| 2026-12-17 | v0.13 | 新增 §8.7 shadcn-svelte 用法审计修复补充（Dialog/Sheet 固定头尾与滚动区、Select/DropdownMenu Group、FieldGroup/FieldLabel/aria-invalid、ToggleGroup 与 Slider、Empty/Skeleton 复用、图标 `data-icon` 约定、`--success`/`--warning` 语义变量与例外登记）；§3 更新 CLI `update` 子命令与 `add --no-deps-install` 纪律；§4 同步弹窗/表单/按钮/按钮组/卡片/加载行口径 |
| 2026-12-18 | v0.15 | 新增 theme-switch-animation 0.8.0 接入补充（依赖评审、§6 依赖表、§8 第 11 项、§8.8 受控模式与 getter options、`html[data-theme-demo-vt]` 摘名规则、Playground 口径改为 9 页演示 + 1 页不支持提示）与本地验证证据（`check` / ESLint / `format:check` / `check-locales` / `test` 23 文件 163 用例 / `svelte-autofixer` / `build` / Playwright 冒烟） |
| 2026-12-17 | v0.14 | 新增 §8.8 Playground 移植与两处键盘排序补充（Playground 10 路由：8 页演示 + 2 页不支持提示；`motion` / `prismjs` 依赖评审与例外登记；标签栏 / 列设置键盘排序）及验证证据；§6 增 `motion`、`prismjs`、`@types/prismjs` 行；状态与 §8 第 11 项同步为方案 B 已完成、30 项可适用功能待上线 |
