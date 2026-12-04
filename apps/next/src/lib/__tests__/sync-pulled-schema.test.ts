import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, describe, expect, it } from "vitest";

const scriptPath = fileURLToPath(
  new URL("../../../scripts/sync-pulled-schema.mjs", import.meta.url),
);

const schemaFixture = `
export const users = pgTable("users", {
  i18NKey: text("i18n_key"),
  rank: text().default(').notNull(),
  deptId: text("dept_id"),
  permissions: bigint({ mode: "number" }).default(0).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow().notNull(),
}, (table) => [
  foreignKey({
    columns: [table.deptId],
    foreignColumns: [depts.id],
    name: "users_dept_id_depts_id_fk"
  }).onDelete("set null"),
]);
`;

const tempDirs: string[] = [];

function createFixture(schema = schemaFixture): string {
  const root = mkdtempSync(join(tmpdir(), "better-admin-l42-"));

  tempDirs.push(root);
  mkdirSync(join(root, ".drizzle-scratch"), { recursive: true });
  mkdirSync(join(root, "src", "db"), { recursive: true });
  writeFileSync(join(root, ".drizzle-scratch", "schema.ts"), schema);
  writeFileSync(
    join(root, ".drizzle-scratch", "relations.ts"),
    "export const relations = {};\n",
  );

  return root;
}

function runScript(cwd: string) {
  return spawnSync(process.execPath, [scriptPath], {
    cwd,
    encoding: "utf8",
  });
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe("sync-pulled-schema", () => {
  it("所有必需修补命中时同步成功", () => {
    const root = createFixture();
    const result = runScript(root);

    expect(result.status).toBe(0);

    const schema = readFileSync(join(root, "src", "db", "schema.ts"), "utf8");

    expect(schema).toContain("i18nKey");
    expect(schema).toContain(".default('')");
    expect(schema).not.toContain("users_dept_id_depts_id_fk");
    expect(schema).toContain('deptId: text("dept_id").references(');
    expect(schema).toContain('bigint({ mode: "bigint" }).default(0n)');
    expect(schema).toContain(".$onUpdate(() => new Date().toISOString())");
  });

  it("必需修补未命中时以 exit 1 失败", () => {
    const root = createFixture(schemaFixture.replace("i18NKey", "i18nKey"));
    const result = runScript(root);

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("i18nKey 命名修补 未命中");
  });
});
