# 非 TypeScript 技术栈的数据访问层不用 Drizzle

ADR 0001 定的「ORM 统一为 Drizzle」只对 TypeScript 技术栈成立：Drizzle 没有 Java 实现，所以 `apps/java` 改用 jOOQ 开源版，表结构映射由代码生成。选 jOOQ 而不是 MyBatis 系或 JPA，是因为 NestJS 的数据层以查询构建器为主，同范式才能做「同一条查询、两种语言」的对照，而 MyBatis-Plus / MyBatis-Flex 自带的逻辑删除与字段填充约定会和项目已有的软删、审计字段规则重叠。这次例外不改变的部分：Schema 真源与迁移仍然只在 NestJS 端（`apps/nest/drizzle/`），数据模型、业务规则、数据类型与契约照旧一致，Java 端的表结构映射只能由生成器从迁移或数据库推导、不得手写。
