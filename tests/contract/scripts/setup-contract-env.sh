#!/usr/bin/env bash
# 契约测试环境准备（CI contract / java job 专用；本机无 PostgreSQL 不执行）。
#
# 输入：
#   - 已就绪的 PostgreSQL 16 (TLS) 容器（复用 nest-e2e 的容器段：localhost:5432，
#     postgres/postgres，sslmode=require）
#   - 仓库根为工作目录
#   - 可选位置参数：额外目标库名（如 java job 传 contract_java）
# 行为：创建目标库（每目标一库），对每库应用 Nest 迁移（Schema 真源）+ seed
#（管理员 admin/admin123）+ 演示池种子（pgcrypto bcrypt；API 无法构造演示角色，
# 与 nest e2e demo spec 的种子级直写口径一致）。
set -euo pipefail

export PGPASSWORD=postgres
PG_PORT="${PG_PORT:-5432}"
run_psql() { psql -h localhost -p "$PG_PORT" -U postgres "$@"; }

DATABASES="contract_nest contract_next contract_nuxt ${*:-}"
echo "[setup] 创建目标库..."
for db in $DATABASES; do
  run_psql -d postgres -tc "SELECT 1 FROM pg_database WHERE datname = '$db'" | grep -q 1 || run_psql -d postgres -c "CREATE DATABASE $db"
done

for db in $DATABASES; do
  echo "[setup] 迁移 + seed：$db"
  (cd apps/nest && DATABASE_URL="postgresql://postgres:postgres@localhost:${PG_PORT}/$db" pnpm db:migrate >/dev/null)
  (cd apps/nest && DATABASE_URL="postgresql://postgres:postgres@localhost:${PG_PORT}/$db" pnpm db:seed >/dev/null)

  echo "[setup] 演示池种子：$db"
  run_psql -d "$db" <<'SQL'
CREATE EXTENSION IF NOT EXISTS pgcrypto;
INSERT INTO roles (id, name, code, enabled, sort)
VALUES ('contract_demo_role_sys', '契约演示管理员角色', 'sys_admin', true, 900),
       ('contract_demo_role_other', '契约演示普通角色', 'contract_demo_other', true, 901)
ON CONFLICT DO NOTHING;
INSERT INTO users (id, username, email, password_hash, display_name, status, employment_status)
VALUES ('contract_demo_admin_user', 'contract_demo_admin', 'contract_demo_admin@contract.test',
        crypt('DemoPass123', gen_salt('bf', 10)), '契约演示管理员', 'active', 'employed'),
       ('contract_demo_other_user', 'contract_demo_other', 'contract_demo_other@contract.test',
        crypt('DemoPass123', gen_salt('bf', 10)), '契约演示普通用户', 'active', 'employed')
ON CONFLICT DO NOTHING;
INSERT INTO user_roles (user_id, role_id)
VALUES ('contract_demo_admin_user', 'contract_demo_role_sys'),
       ('contract_demo_other_user', 'contract_demo_role_other')
ON CONFLICT DO NOTHING;
-- 演示管理员角色按菜单声明位全量授权（与 demo-reset 的 DECLARED 口径一致）：
-- 登录后侧边栏可见全部菜单，GUI 冒烟与权限类断言才能跑通
INSERT INTO role_menus (role_id, menu_id, permissions)
SELECT 'contract_demo_role_sys', m.id, m.permissions FROM menus m
ON CONFLICT DO NOTHING;
SQL
done

echo "[setup] 完成"
