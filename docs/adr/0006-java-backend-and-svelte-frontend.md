# 新增 Java 后端与 Svelte 前端

2026-12-13 决定在四端与 NestJS 之外新增两个实现：`apps/java` 是与 NestJS 平行的后端，用 Spring Boot 实现同一份契约；`apps/svelte` 是纯前端，用 SvelteKit 的 SPA 模式（关闭 SSR）加 shadcn-svelte，默认连接 NestJS，因此不写第四个服务端实现。Java 端只交付代码、不部署、不提供线上地址，以契约一致性验证全绿为完成标准。选它们是因为现有三个服务端实现同为 TypeScript + Drizzle，Java 是唯一跨语言的后端对照，Svelte 是 React、Vue 之外的第三种前端范式。代价是同一套业务在服务端要多维护一份，每次功能变更要多同步一个前端，一致性继续靠契约与功能矩阵守住；Svelte 端按功能矩阵的里程碑分批对齐，Java 端以契约全量为完成标准。
