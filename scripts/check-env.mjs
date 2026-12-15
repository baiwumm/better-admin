#!/usr/bin/env node
/* eslint-disable no-console -- CLI 自检输出，逐行报表是唯一目的 */

/**
 * 密钥自检：确认当前进程里该子应用需要的环境变量都已注入。
 *
 * 用法（在子应用目录内，经 *:secrets 脚本注入后调用）：
 *   node ../../scripts/check-env.mjs nest
 *
 * 真源是 Infisical 项目 `better-admin`（环境 `prod`）：`/shared` 放跨应用共用的密钥，
 * `/nest`、`/next`、`/nuxt` 放各自独有的键，注入时 `--path` 叠加（AGENTS.md §9）。
 * `JWT_REFRESH_SECRET` 故意不入库（空串 = 未设置 → 回退 `JWT_SECRET`），故不作必需项。
 */
import process from "node:process";

const APPS = {
  nest: {
    required: ["DATABASE_URL", "JWT_SECRET"],
    optional: [
      "SUPABASE_URL",
      "SUPABASE_SECRET_KEY",
      "SEED_ADMIN_PASSWORD",
      "CONTRACT_PASSWORD",
      "PORT",
      "LOG_API_ENABLED",
    ],
  },
  next: {
    required: ["DATABASE_URL", "JWT_SECRET"],
    optional: ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "DEMO_MODE"],
  },
  nuxt: {
    required: ["DATABASE_URL", "JWT_SECRET"],
    optional: [
      "SUPABASE_URL",
      "SUPABASE_SECRET_KEY",
      "SUPABASE_AVATAR_BUCKET",
      "DEMO_MODE",
      "NUXT_PUBLIC_APP_NAME",
      "NUXT_PUBLIC_APP_DESC",
      "NUXT_PUBLIC_API_BASE_URL",
    ],
  },
  // Java 端（Spring Boot + jOOQ，只交付代码不部署）：DATABASE_URL 为 JDBC URL 形式
  // （Infisical /java 路径，端口 5432）；JWT_REFRESH_SECRET 留空回退，不作必需项。
  java: {
    required: ["DATABASE_URL", "JWT_SECRET"],
    optional: [
      "SUPABASE_URL",
      "SUPABASE_SECRET_KEY",
      "DEMO_MODE",
      "PORT",
      "LOG_API_ENABLED",
      "THROTTLE_ENABLED",
      "CORS_ORIGINS",
    ],
  },
};

const app = process.argv[2];
const config = APPS[app];

if (!config) {
  console.error(`用法：node scripts/check-env.mjs <${Object.keys(APPS).join("|")}>`);
  process.exit(2);
}

const isSet = (key) => {
  const value = process.env[key];
  return typeof value === "string" && value.trim() !== "";
};

const missing = config.required.filter((key) => !isSet(key));

for (const key of config.required) {
  console.log(`${isSet(key) ? "set    " : "MISSING"} ${key}`);
}
for (const key of config.optional) {
  console.log(`${isSet(key) ? "set    " : "-      "} ${key}（可选，未设置走代码默认值）`);
}

if (missing.length > 0) {
  console.error(`\n${app}：${missing.length} 个必需键未注入 —— 请用该子应用的 *:secrets 脚本运行。`);
  process.exit(1);
}

console.log(`\n${app}：${config.required.length} 个必需键全部已注入。`);
