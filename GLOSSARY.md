# Better Admin

同一套 Admin 产品在多个技术栈上的完整实现，共用一份 PostgreSQL 数据库与一份 API 契约。

## Language

**四端**：
React、Vue、Next.js、Nuxt 四个前端实现，是首批完成功能对齐的一组。
_Avoid_：四个版本、四个项目

**五端**：
四端加上 NestJS——NestJS 只提供 REST API，不参与 UI 对齐。
_Avoid_：五个版本

**六端**：
五端加上官网文档站 `apps/website`，用于部署与 CI 口径；Svelte 端随阶段三（M0–M4 全部完成）一次合入并首次上线后按部署列表另行计入（当前 M0 + M1 已实现并完成验收修复，M2、M3 已实现并通过本地七门禁与文档回写，M4 文档收尾与上线配置核对完成（待合入上线））。
_Avoid_：六个应用（除非明确指应用目录集合）

**前端实现**：
参与功能对齐与 UI 一致性判定的前端实现集合；当前为四端与 Svelte 端。
_Avoid_：全部端、前端总数

**Svelte 端**：
`apps/svelte`，React、Vue 之外的第三种前端范式实现，纯前端、默认连接 NestJS API，按里程碑分批对齐；M0 + M1 已实现并完成验收修复，M2、M3 已实现并通过本地七门禁与文档回写，M4 文档收尾与上线配置核对完成（待合入上线）；阶段三全部完成后一次验收、合入并首次上线。
_Avoid_：SvelteKit 端、第五端

**Java 端**：
`apps/java`，与 NestJS 平行的后端实现，只提供 REST API，实现同一份契约；只交付代码，不部署（阶段二 B0–B5 及验收补修已交付并合入 `main`）。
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
契约文件自身的版本号（如 v1.14.1），与产品版本（根 `package.json` 的 `version`）相互独立。
_Avoid_：接口版本、API 版本号

**契约基建**：
为新增实现先行补齐的三项能力——框架无关的契约测试套件、契约类型生成、Playwright 跨端 GUI 冒烟；执行计划见 `docs/plan-java-svelte.md`。
_Avoid_：基础设施（与功能矩阵里的「基础设施」功能分组重名）、前置工程

**演示场**：
`/playground/*` 下的组件演示页面集合，四端保持一致；它是组件橱窗，不属于 Admin 产品功能。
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
