# Better Admin — Java 后端

与 NestJS 平行的 **Java 后端**：实现同一份 API Contract（`apps/nest/openapi/openapi.yaml`，当前 v1.14.10），不单独定义接口；**只交付代码、不部署、无线上地址**，完成标准是框架无关契约测试全绿（`tests/contract`，Java 目标 77/77 操作）。

- 技术栈：Spring Boot 4.2.0 + Java 25 + jOOQ 3.21.9（表映射由 Drizzle 迁移经 DDLDatabase 生成、不手写，ADR 0007）+ Spring Security（无状态，JWT 资源服务器）+ Bean Validation
- API 层由 openapi-generator 7.28.0 生成接口与模型（`target/generated-sources/openapi`），控制器实现生成的 `*Api` 接口——**缺一个操作就是编译错误**，契约全量由编译器把关
- 认证、密码哈希、数据库与 Nest 完全互认（HS256 令牌载荷 / bcrypt cost 10 / SHA-256 托管摘要），契约测试 TokenInteropTest 固化互认夹具
- 行为对齐 Nest：交叉件（统一错误体、响应信封、限流 / trust proxy 3、演示只读守卫、安全头、CORS、API/错误日志）、排序/分页/软删口径、位掩码、UTC 毫秒时间截断、UTC+8 统计日界、进程内定时任务（日志清理 / 刷新令牌清理 / 公告定时发布）与优雅停机

## Commands

```bash
./mvnw verify            # 编译 + 生成（契约接口 / jOOQ 表映射）+ 单元测试（不连库）
./mvnw package -DskipTests
./mvnw spring-boot:run   # 本地启动（需按 .env.example 注入环境变量）
```

本机需要 JDK 25（`JAVA_HOME` 指向 JDK 25 安装目录）；Maven 由 Wrapper（3.9.16）提供，不需要单独安装。本机构建**不连数据库**；需数据库的集成/契约测试在 CI 的 `java` job（TLS PostgreSQL 16 + `tests/contract` 契约套件）运行。

## Environment variables

见 [`.env.example`](./.env.example)：与 Nest 同键名（`DATABASE_URL`、`JWT_SECRET`、`JWT_REFRESH_SECRET` 留空回退、`REFRESH_EXPIRES_IN*`、`DEMO_MODE`、`THROTTLE_ENABLED`、`LOG_*`、`SUPABASE_*`、`CORS_ORIGINS`、`PORT`）。差异仅一处：`DATABASE_URL` 为 **JDBC URL**（`jdbc:postgresql://...:5432/postgres?user=...&password=...`，JDBC 默认预编译语句故用 5432 而非 6543 事务池）。真实密钥统一由 Infisical 注入（`/shared` + `/java`），**绝不入库**。自检：`node ../../scripts/check-env.mjs java`（在 Infisical 注入环境下）。

## CI 契约验证

`.github/workflows/ci.yml` 的 `java` job：`./mvnw verify` → 起 TLS PostgreSQL 16 建 `contract_java` 库（Nest 迁移 + seed + 演示池）→ `pnpm test` 跑全量契约套件（`CONTRACT_TARGETS=[java]`，含 77 操作覆盖报告）→ 失败上传服务日志与覆盖报告。`tests/contract/scripts/setup-contract-env.sh` 同时服务 `contract` 与 `java` job。

## 代码结构

```text
cc.betteradmin
├── auth/       认证（登录 / demo-login / me / 刷新轮换 / 登出）与定时清理
├── account/    我的账户（资料 / 邮箱 / 密码 / 头像 Storage 中转）
├── users/ roles/ menus/ dict/ permissions/ logs/   核心管理六模块
├── org/        组织 / 岗位 / 通讯录
├── notice/     公告 / 站内信 / 定时发布
├── stats/      Dashboard 概览统计
├── security/   JwtService（原生 HmacSHA256）/ JwtAuthFilter / SecurityConfig
├── common/     错误体与异常映射 / 请求体上限 / 限流 / 演示守卫 / 安全头 / 时间序列化 / 组织共享件
├── config/     EnvConfig / JooqConfig / SchedulingConfig
└── logs/       LogsWriter / LogCleanupService
```
