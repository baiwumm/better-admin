/**
 * 将 drizzle-kit pull 的产物同步为仓库内的 schema 定义（db/schema.ts）。
 *
 * 背景：pull 会把 schema.ts / relations.ts 写入 out 目录，并顺带生成
 * 初始迁移 SQL 与 meta 快照；Next 端不使用迁移（真源在 nest/drizzle/），
 * 因此 out 指向 gitignored 的 .drizzle-scratch/，本脚本把两个需要的文件
 * 拷入 db/ 并清空暂存目录。
 */
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const scratch = join(process.cwd(), ".drizzle-scratch");
const dbDir = join(process.cwd(), "src", "db");

/** 精确修补必须命中；上游格式变化时立即失败，避免带缺陷的 schema 被静默写回。 */
function replaceRequired(content, pattern, replacement, label) {
  const next =
    typeof pattern === "string"
      ? content.replaceAll(pattern, replacement)
      : content.replace(pattern, replacement);

  if (next === content) {
    console.error(`[db:pull-sync] ${label} 未命中，drizzle-kit 输出格式可能已变化`);
    process.exit(1);
  }

  return next;
}

for (const file of ["schema.ts", "relations.ts"]) {
  const src = join(scratch, file);

  if (!existsSync(src)) {
    console.error(`[db:pull-sync] 缺少产物 ${file}，pull 可能未成功执行`);
    process.exit(1);
  }

  let content = readFileSync(src, "utf8");

  if (file === "schema.ts") {
    // 修复 drizzle-kit 内省的命名怪癖：i18n_key 列被生成为 i18NKey（N 界错误大写），
    // 与 Nest 端 schema 的 i18nKey 属性名对齐（DB 列名 i18n_key 不变）
    content = replaceRequired(content, "i18NKey", "i18nKey", "i18nKey 命名修补");
    // 修复 drizzle-kit 序列化器对空字符串默认值的输出缺陷
    // （如 posts.rank 的 ''::text 被写成 default(')，是未闭合的字面量）
    content = replaceRequired(
      content,
      ".default(')",
      ".default('')",
      "空字符串默认值修补",
    );
    // 修复 users ↔ depts 循环引用导致的 TS 推断死循环（users implicitly any）：
    // 把 users.deptId 的第三参数 FK 声明改为列上的惰性 .references()（drizzle
    // 官方对循环引用的标准写法，见 https://orm.drizzle.team 迁移生成器文档）。
    // depts.leaderId → users.id 保持在 depts 的第三参数里（users 已先行定义）。
    content = replaceRequired(
      content,
      /\n\s*foreignKey\(\{\s*\n\s*columns: \[table\.deptId\],\s*\n\s*foreignColumns: \[depts\.id\],\s*\n\s*name: "users_dept_id_depts_id_fk"\s*\n\s*\}\)(?:\.onDelete\("[a-z ]+"\))?/,
      "",
      "users.deptId 外键修补",
    );
    // 移除外键后可能残留的双逗号 / 数组尾逗号属于可选格式清理，不强制命中。
    content = content.replace(/,\s*,/g, ",");
    content = content.replace(/,(\s*\n\s*\])/g, "$1");
    // 权限位列必须以 bigint 模式取值：super_admin 全量位 9223372036854775807
    // 超出 Number 安全整数（2^53），mode:"number"（drizzle-kit 内省默认）会
    // 精度丢失导致位运算失真；Nest 端手写 schema 即为 mode:"bigint"。
    content = replaceRequired(
      content,
      'bigint({ mode: "number" }).default(0).notNull()',
      'bigint({ mode: "bigint" }).default(0n).notNull()',
      "权限位 bigint 模式修补",
    );
    content = replaceRequired(
      content,
      /(^[ \t]+)deptId: text\("dept_id"\),/gm,
      '$1deptId: text("dept_id").references((): AnyPgColumn => depts.id, { onDelete: "set null" }),',
      "users.deptId 惰性引用修补",
    );
    // pull 产物不包含 Drizzle 的客户端更新时间钩子；所有业务表 updatedAt
    // 统一补回，避免下次 db:pull 再次丢掉 Nest 已有的自动维护语义。
    content = replaceRequired(
      content,
      /(^[ \t]+)updatedAt: timestamp\("updated_at", \{ withTimezone: true, mode: ["']string["'] \}\)(?:\.defaultNow\(\)\.notNull\(\)|\r?\n[ \t]+\.defaultNow\(\)\r?\n[ \t]+\.notNull\(\))(,?)/gm,
      (_match, indent, comma) =>
        `${indent}updatedAt: timestamp("updated_at", { withTimezone: true, mode: "string" })\n${indent}  .defaultNow()\n${indent}  .notNull()\n${indent}  .$onUpdate(() => new Date().toISOString())${comma}`,
      "updatedAt 自动维护钩子修补",
    );
  }
  writeFileSync(join(dbDir, file), content);
}

rmSync(scratch, { recursive: true, force: true });

console.log("[db:pull-sync] 已同步 db/schema.ts 与 db/relations.ts，暂存目录已清除");
