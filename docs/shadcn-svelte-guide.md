# shadcn-svelte 组件使用指引（Svelte 端）

> 本文档是 Svelte 端使用 **shadcn-svelte** 的操作性指引；硬性规则真源见 [`AGENTS.md`](../AGENTS.md) §22。
> API 事实来源：shadcn-svelte 官方文档 https://shadcn-svelte.com/docs 与 Svelte / SvelteKit 官方文档 https://svelte.dev/docs 。**禁止凭记忆或猜测使用 Svelte / SvelteKit / shadcn-svelte API**，动手前必须查官方文档或已安装 Skill（见 §7）。
> UI 对齐基准：React 端（页面结构 / 交互行为）；组件视觉直接使用 shadcn-svelte 默认风格。
> **状态**：Svelte 端于 2026-12-13 决策新增，**尚未开始实现**。§1–§7 是已核实的选型与官方事实（版本号为当日 npm registry 查询值），§8 是 M0 要逐项实测的清单；实测结论回写本文，反直觉的行为沉淀到 `mechanisms.md`。

---

## 1. 运行形态：SvelteKit 的 SPA 模式

Svelte 端是纯前端，不写第四个后端。用 SvelteKit 而不是纯 Vite，原因在路由：`@tanstack/svelte-router` 在 npm 上不存在，纯 Vite 下只剩 hash 路由的 `svelte-spa-router` 还在维护（`svelte-routing`、`svelte-navigator` 已停更），而 Admin 骨架依赖 history 路由、动态菜单路由、守卫与路由过渡。

SvelteKit 官方的 SPA 模式（https://svelte.dev/docs/kit/single-page-apps ）：

- 适配器用 `@sveltejs/adapter-static`，配置 `fallback`；官方建议不要用 `index.html` 作 fallback 名，以免与预渲染冲突。
- 根 `+layout` 导出 `export const ssr = false;`。
- 前提：仓库里不能有任何 `+page.server.ts`、`+layout.server.ts`、`+server.ts`。
- SvelteKit 3 起 `svelte.config.js` 不再支持，配置写在 `vite.config.js`。

后端：默认连接 NestJS API（2026-12-13 用户确认），API 地址经构建期公开环境变量配置。**写法与 React / Vue 的 `VITE_*` 不同**：SvelteKit 3 用 `src/env.ts` 里导出的 `defineEnvVars({ ... })` 声明变量，`public: true` 表示可被浏览器代码访问、`static: true` 表示构建期内联，`schema` 可选（Standard Schema 或返回值的函数，校验失败则启动或构建失败）；业务代码从 `$app/env/public` 导入。官方把 `$env/*` 系列模块标为 **SvelteKit 3 已废弃、SvelteKit 4 移除**，不得使用。变量命名约定见 [`plan-java-svelte.md`](plan-java-svelte.md) §10 第 18 项（已确认）。

部署形态与 React / Vue 相同（静态 SPA，线上域名 `svelte.better-admin.cc`，规划中），深链回退规则见 `AGENTS.md` §17 与 `launch-runbook.md`。

## 2. 组件优先级（硬性）

规则见 `AGENTS.md` §22。可检查标准：

1. 业务页面中出现的基础控件必须能对应到 shadcn-svelte 组件，或「注释说明了原因的项目级自定义组件」。
2. 引入任何第三方 Svelte 组件（含无头库）前，必须有评审记录；未记录视为违规。
3. **禁止引入** Skeleton、Melt、Flowbite Svelte、daisyUI 等替代 UI 库。

## 3. 拷入组件的纪律

shadcn-svelte 以源码形式提供组件：每个组件一个文件夹，多部件组件拆成多个文件并由 `index.ts` 汇出（官方安装文档）。

- **落点**：`src/lib/components/ui/<name>/`。**导入别名**：SvelteKit 3 的官方别名是 `#lib`——`npx sv create` 脚手架会在 `package.json` 的 `imports` 里声明 `"#lib": "./src/lib/index.js"` 与 `"#lib/*": "./src/lib/*"`（借 Node 的子路径导入，Vite 与 TypeScript 原生解析）；官方把 `$lib` 标为旧别名。shadcn-svelte 的文档与 Skill 示例仍写 `$lib`，其 CLI 能否直接配成 `#lib`（`init` 的 `--ui-alias`）在 M0 实测（§8 第 1 项），实测前以 `#lib` 为默认。
- **添加与覆盖只走 CLI**：`npx shadcn-svelte@latest add <component>`；覆盖已有文件用 `-o, --overwrite`。官方 CLI 文档页列出 `init`、`add`、`apply`、`registry build` 四个子命令，**未列 `update`**，批量更新方式在 M0 实测后补记。
- **导入约定**（`shadcn-svelte` Skill；示例里的 `$lib` 按本项目实际别名替换）：多部件组件用命名空间导入，如 `import * as Dialog from "#lib/components/ui/dialog"` 后 `Dialog.Content`；单组件文件夹用具名导入，如 `import { Button } from "#lib/components/ui/button"`。以 `components.json` 的别名为准，不硬编码路径。
- **修改**：业务代码在拷入件之外拼装，不改拷入件；确需修改的在文件头注释写明改了什么、为什么，便于下次覆盖时合并。

## 4. 常用组件映射表（Better Admin 场景 → shadcn-svelte）

组件名来自官方文档与 `shadcn-svelte` Skill；props / slots 细节以官方各组件页为准，「要点」列在 M0 逐个补全。

| 场景 | 组件 | 已核实的要点 |
| --- | --- | --- |
| 侧边栏 | `Sidebar.Provider` / `Sidebar.Root` / `Sidebar.Header` / `Sidebar.Content` / `Sidebar.Group` / `Sidebar.Footer` / `Sidebar.Trigger` | `collapsible` 可选 `offcanvas` / `icon` / `none`；`bind:open` 受控；移动端有 `openMobile` / `isMobile`；常量 `SIDEBAR_COOKIE_NAME` |
| 按钮 / 输入 / 文本域 | `Button` / `Input` / `Textarea` | `Button` 没有 loading 态，用 `Spinner` + `disabled` 组合 |
| 弹窗 / 确认 / 抽屉 | `Dialog` / `AlertDialog` / `Sheet` / `Drawer` | 四者都必须有 Title（视觉隐藏用 `class="sr-only"`）；受控开合用根节点 `bind:open` |
| 下拉菜单 / 选择 | `DropdownMenu` / `Select` | Item 放在各自的 Group 内 |
| 命令面板 | `Command` | Item 放在 `Command.Group` 内 |
| 表单布局 | `Field`（`Field.FieldGroup` / `Field.Field`） | 表单不用裸 `div` + `space-y-*`；校验态走 `data-invalid` + `aria-invalid` |
| 输入组 | `InputGroup` | 用 `InputGroup.Input` / `InputGroup.Textarea`，不用裸 `Input` |
| 卡片 / 标签页 | `Card` / `Tabs` | 用完整的 `Card.Header` / `Title` / `Description` / `Content` / `Footer`；`Tabs.Trigger` 必须在 `Tabs.List` 内 |
| 提示 / 空态 / 加载 | `Alert` / `Empty` / `Skeleton` / `Spinner` / `Separator` | 提示块用 `Alert`、空态用 `Empty`，不手写带样式的 `div`；分隔用 `Separator` |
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
| 弹窗 | `Modal` | `UModal` | `Dialog` / `AlertDialog` |
| 抽屉 | `Drawer` | `UDrawer` / `USlideover` | `Sheet` / `Drawer` |
| 标签页 / 卡片 | `Tabs` / `Card` | `UTabs` / `UCard` | `Tabs` / `Card` |
| Toast | `toast`（react-aria） | `useToast()` | `svelte-sonner` 的 `toast()` |
| 命令面板 | 自研 | `UDashboardSearch` / `UCommandPalette` | `Command` |
| 侧边栏 | HeroUI 双栏 + 自研导航 | `UDashboardSidebar` | `Sidebar.*` |
| 浮层开合状态 | `useOverlayState()` | 组件 `v-model:open` | 根节点 `bind:open` |

Switch、日期选择等控件未在本次核实范围内，M0 核对后补入本表。

## 6. 配套选型与依据

shadcn-svelte 只覆盖基础组件，其余能力的选型如下（版本号为 2026-12-13 的 npm registry `latest`，例外在行内单独注明；实际安装按 `AGENTS.md` §15 锁版本）。

| 能力 | 选型 | 版本 | 依据 | 状态 |
| --- | --- | --- | --- | --- |
| 路由 | SvelteKit 内置 | `@sveltejs/kit` 3.5.2 | 见 §1 | 已定 |
| 服务端状态 | `@tanstack/svelte-query` | 5.90.2（**不是** `latest`） | 其余前端用的都是 TanStack Query 5.x，这里取 5.x 线的最新版以保持同一大版本；registry 的 `latest` 已是 6.4.10，不采用 | 已定；安装时复核 5.x 最新补丁版 |
| 表格 | `@tanstack/svelte-table` | 9.3.2 | 与 React 端 `react-table` 同为 v9 | 已定 |
| 图表 | `@unovis/svelte` | 1.8.1 | 与 Vue 端 `@unovis/vue` 同版本同引擎，Dashboard 两图口径一致 | 已定 |
| 图标 | `@lucide/svelte` | 1.91.0 | 官方安装文档的图标库 | 已定 |
| i18n | `i18next` | 27.2.12 | 框架无关，语言包格式与 React / Next 一致，可复用同步脚本 | 已定；响应式封装见 §8 |
| Toast | `svelte-sonner` | 1.2.3 | `shadcn-svelte` Skill 的约定 | 已定 |
| 表单校验 | 候选 `sveltekit-superforms` | 3.1.0 | Svelte 生态的事实标准 | **待 M0 实测**，定稿前不引入 |
| 暗色模式切换 | 候选 `mode-watcher` | 1.1.0 | 官方只约定 `.dark` 类（`:root` 浅色、`.dark` 深色） | **待 M0 实测** |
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

## 8. M0 待实测清单

| # | 事项 | 为什么要测 | 通过标准 |
| --- | --- | --- | --- |
| 1 | `shadcn-svelte` CLI 在 SvelteKit 3 下初始化 | 三个未对齐点：官方 SvelteKit 安装页仍写「在 `svelte.config.js` 的 `kit.alias` 配置」，而 SvelteKit 3 已不支持该文件；文档与 Skill 示例用旧别名 `$lib`，SvelteKit 3 的官方别名已是 `#lib`（§3）；官方示例配置文件是 `vite.config.js`，本项目约定 `.ts` | `init` 能跑完并生成 `components.json`；别名配成 `#lib` 后 `add` 进来的组件导入路径正确、能通过 `svelte-check`；`vite.config.ts` 形式可用 |
| 2 | SPA 模式构建 | 静态产物要含 fallback 页，且仓库内无服务端文件 | `vite build` 通过，产物可本地预览深链 |
| 3 | 表单校验方案 | `sveltekit-superforms` 面向 SvelteKit 设计，SPA 模式下的适用性未知 | 能复用 Zod schema 并对接 `Field` 的校验态 |
| 4 | 暗色模式切换器 | 官方只约定 `.dark` 类 | 能与 React 端一样支持 system / light / dark 三态 |
| 5 | `i18next` 响应式封装 | 语言切换要触发重渲染，且要接入 `sync-locales` | 切换语言即时生效；`check-locales` 可复用 |
| 6 | 命令面板的中文搜索 | `Command` 的过滤行为对中文菜单名是否可用未知 | 中文与拼音前缀都能命中菜单 |
| 7 | 页面保活（多标签页） | Svelte 没有 KeepAlive 原语 | 方案确定并记入 `mechanisms.md`，或登记为已知差异 |
| 8 | 路由过渡动画 | 官方入口已核实（2026-12-13）：`onNavigate` 的回调返回 Promise 时，SvelteKit 会等它完成再结束导航，文档点名可配合 `document.startViewTransition`；回调也可返回一个函数，在 DOM 更新后调用。未核实的是偏好设置的 9 种预设、3 档速度如何落到视图过渡的 CSS 上，以及不支持的浏览器与「减少动态效果」的降级 | 能复用偏好设置里的 9 种预设与 3 档速度；不支持的浏览器与开启「减少动态效果」时无动画但导航正常 |
| 9 | DataTable | 项目自研 DataTable 组合件要对接 `@tanstack/svelte-table` | 列显隐、排序、分页、行选择可用 |
| 10 | 偏好设置九项 | 主题色、圆角等要落到 shadcn-svelte 的 CSS 变量上 | 九项全部生效并持久化 |
| 11 | 演示场依赖 | `react-okr-tree` / `vue3-okr-tree` 没有 Svelte 版，`theme-switch-animation` 没有 svelte 入口 | M4 决定补包或把演示场标为 ⬜ |
| 12 | 公开环境变量 | SvelteKit 3 用 `src/env.ts` 的 `defineEnvVars`（§1），与 React / Vue 的 `VITE_*` 机制不同；变量命名约定见计划文档 §10 第 18 项 | `vite build` 产物里内联的是构建期传入的 API 地址；未传入时回退 `http://localhost:3000/api` 并有明确提示 |
| 13 | 本地开发端口 | Vite 默认 5173 与 React 端撞端口（React 开了 `strictPort`） | 定下固定端口并写入 Nest 跨域白名单与文档站「快速开始」的端口一览 |

## 9. 变更记录

| 日期 | 版本 | 说明 |
| --- | --- | --- |
| 2026-12-13 | v0.1 | 初版：随 Svelte 端组件库决策（shadcn-svelte）建立；记录运行形态、组件纪律、已核实的选型与 M0 待实测清单。Svelte 端代码尚未开始 |
| 2026-12-13 | v0.2 | 明确后端默认连接 NestJS 与线上域名（§1）；更正 §6 中 `@tanstack/svelte-query` 的版本——取 5.x 线（与其余前端同大版本），不是 registry `latest` 的 6.x |
| 2026-12-13 | v0.3 | 按 Svelte 官方文档工具（`npx @sveltejs/mcp`）取回的原文更正三处过时写法：库目录别名改为 `#lib`（`$lib` 是旧别名，§3）；环境变量改为 `src/env.ts` + `defineEnvVars`（`$env/*` 系列已废弃，§1）；补入路由过渡的官方入口 `onNavigate`（§8 第 8 项）。M0 清单新增第 12、13 项（公开环境变量、本地开发端口） |
| 2026-12-15 | v0.4 | §4 弹窗行「三者」更正为「四者」（该行列了 Dialog / AlertDialog / Sheet / Drawer 四个组件）；其余选型与 M0 清单不变，待 M0 实测后回写 §8 |
