# Better Admin

同一套 Admin 产品在多个技术栈上的完整实现，共用一份 PostgreSQL 数据库与一份 API 契约。

## Language

**四端（首批四端）**：
React、Vue、Next.js、Nuxt 四个首批前端实现。
_Avoid_：四个版本、四个项目

**五个前端**：
React、Vue、Next.js、Nuxt、Svelte 五个前端实现，参与功能对齐与 UI 一致性判定。
_Avoid_：全部端、前端总数

**后端**：
NestJS（线上 REST API，服务 React / Vue / Svelte）与 Java（与 NestJS 平行的后端，实现同一契约，只交付代码、不部署）。
_Avoid_：把 Java 称为线上服务

**线上站点**：
官方文档站 + React / Vue / Next.js / Nuxt / Svelte / NestJS 均已上线；Java 不提供线上地址。
_Avoid_：用「五端 / 六端」泛指部署集合（随扩栈已过时，按「五个前端」「线上站点」表述）

**Svelte 端**：
`apps/svelte`，纯前端 SPA、连接 NestJS API，组件库为 shadcn-svelte；M0–M4 已全部实现，2026-12-18 已合入 `main` 并首次上线（`svelte.better-admin.cc`），30 项可适用功能全部 ✅（Playground 为 9 页演示 + 1 页不支持提示，仅 `react-okr-tree` 保留提示页）。
_Avoid_：SvelteKit 端、第五端

**Java 端**：
`apps/java`，与 NestJS 平行的后端实现，Spring Boot + jOOQ，实现同一份契约；已合入 `main`，只交付代码、不部署。
_Avoid_：Spring 端、Java 版本

**UI Source of Truth**：
React 实现；页面结构、组件行为、交互与 Design Tokens 以它为基准。
_Avoid_：基准版本、主版本、母版

**独立全栈**：
Next.js 与 Nuxt 两个实现，自带 Server API 直连数据库，不依赖 NestJS。
_Avoid_：全栈端、后端替代品

**契约**：
`apps/nest/openapi/openapi.yaml` 定义的 API Contract，是所有实现共用的唯一真源。
_Avoid_：接口文档、API 规范

**契约版本**：
契约文件自身的版本号（如 v1.14.10），与产品版本（根 `package.json` 的 `version`）相互独立。
_Avoid_：接口版本、API 版本号

**契约基建**：
为新增实现先行补齐的三项能力——框架无关的契约测试套件、契约类型生成、Playwright 跨端 GUI 冒烟；已于阶段一完成并合入 `main`。
_Avoid_：基础设施（与功能矩阵里的「基础设施」功能分组重名）、前置工程

**演示场**：
`/playground/*` 下的组件演示页面集合，五个前端保持一致（Svelte 为 9 页演示 + 1 页不支持提示）；它是组件橱窗，不属于 Admin 产品功能。
_Avoid_：Playground 示例、demo 页

**功能矩阵**：
`docs/feature-matrix.md`，前端实现功能对齐状态的唯一追踪源。
_Avoid_：功能清单、功能列表

**演示模式**：
服务端 `DEMO_MODE=true` 时开放的只读演示环境，包含 `DEMO_READONLY` 只读守卫与快捷登录。
_Avoid_：demo 模式、演示开关

**全量位**：
`super_admin` 角色持有的全 1 权限掩码；库内以 `-1n` 存储，对外 JSON 归一化为 `9223372036854775807`。
_Avoid_：超级权限、全部权限值

**项目级自定义组件**：
组件库内置组件之上、基于该库原子组件拼装的组件；与内置组件共同构成「内置 → 项目级自定义 → 第三方」的组件策略，各前端实现同理。
_Avoid_：业务组件、封装组件
