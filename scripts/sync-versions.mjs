/**
 * 版本同步脚本：把根 package.json 的 version 分发到各子项目 package.json 与
 * Java 端 pom.xml（项目自身 version，不碰 parent / 依赖版本）。
 *
 * 版本约定（见 AGENTS.md §15）：根 package.json 是产品级版本的唯一真源，
 * 各子项目（同一产品的多套实现 + 后端）在同一 release 内与根保持一致。
 * 发布流程：改根 version → `pnpm sync-versions` → 单个提交 → 打 git tag。
 *
 * 子项目按 apps/ 下的目录名列举、存在才处理——后续新增子应用时脚本
 * 无需改动；version 未变化的文件不重写（保持 git diff 干净）。
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rootDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const appsDir = path.join(rootDir, "apps");
// 实际枚举 apps/ 下的子目录，而不是手写清单：手写清单已经漏掉过 website，
// 导致根 version 升到 0.2.0 时文档站还停在 0.1.0。
const SUB_PROJECTS = readdirSync(appsDir, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => `apps/${entry.name}`)
  .sort();

const rootPkg = JSON.parse(
  readFileSync(path.join(rootDir, "package.json"), "utf8"),
);

const checkOnly = process.argv.includes("--check");

if (!rootPkg.version) {
  console.error("根 package.json 缺少 version 字段，终止同步。");

  process.exit(1);
}

const version = rootPkg.version;
let updated = 0;
let unchanged = 0;
const drift = [];

for (const dir of SUB_PROJECTS) {
  const pkgPath = path.join(rootDir, dir, "package.json");

  if (existsSync(pkgPath)) {
    const pkgRaw = readFileSync(pkgPath, "utf8");
    const pkg = JSON.parse(pkgRaw);
    // 保留子项目原有缩进（svelte 用 tab，其余用 2 空格），避免发版提交产生整文件 diff
    const indent = /^\{\r?\n\t/.test(pkgRaw) ? "\t" : 2;

    if (pkg.version === version) {
      unchanged += 1;

      continue;
    }

    const previous = pkg.version ?? "(缺失)";

    drift.push(`${dir}/package.json: ${previous} -> ${version}`);

    if (!checkOnly) {
      pkg.version = version;
      writeFileSync(pkgPath, `${JSON.stringify(pkg, null, indent)}\n`);
      updated += 1;
      console.log(`${dir}: ${previous} -> ${version}`);
    }
  }

  // Java 端 Maven 项目：只改「项目自身」的 version（位于 </parent> 之后的第一处
  // <version>，即 artifactId better-admin-java 的版本），不碰 parent / 依赖版本。
  const pomPath = path.join(rootDir, dir, "pom.xml");

  if (!existsSync(pomPath)) continue;

  const pom = readFileSync(pomPath, "utf8");
  const parentEnd = pom.indexOf("</parent>");
  const searchStart = parentEnd >= 0 ? parentEnd + "</parent>".length : 0;
  const head = pom.slice(0, searchStart);
  const tail = pom.slice(searchStart);
  const versionMatch = tail.match(/<version>([^<]+)<\/version>/);

  if (!versionMatch) {
    console.warn(`${dir}/pom.xml 未找到项目 <version>，跳过`);
    continue;
  }

  if (versionMatch[1] === version) {
    unchanged += 1;

    continue;
  }

  const previous = versionMatch[1];

  drift.push(`${dir}/pom.xml: ${previous} -> ${version}`);

  if (!checkOnly) {
    writeFileSync(
      pomPath,
      head + tail.replace(/<version>[^<]+<\/version>/, `<version>${version}</version>`),
    );
    updated += 1;
    console.log(`${dir}/pom.xml: ${previous} -> ${version}`);
  }
}

if (checkOnly && drift.length > 0) {
  console.error(`版本不一致（目标 ${version}）：\n${drift.map((d) => `  - ${d}`).join("\n")}`);
  console.error("请运行 `pnpm sync-versions` 后再提交。");
  process.exit(1);
}

console.log(
  checkOnly
    ? `版本一致性检查通过（目标 ${version}）：${unchanged} 个一致。`
    : `版本同步完成（目标 ${version}）：更新 ${updated} 个，一致 ${unchanged} 个。`,
);
