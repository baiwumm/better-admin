import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(scriptDir, "..");
const require = createRequire(path.join(repoRoot, "apps/next/package.json"));
const ts = require("typescript");

const config = JSON.parse(
  readFileSync(path.join(scriptDir, "isomorphic-drift.json"), "utf8"),
);

function normalize(source) {
  const withoutClientDirective = source.replace(
    /^\s*["']use client["'];?\s*/,
    "",
  );
  const sourceFile = ts.createSourceFile(
    "isomorphic.ts",
    withoutClientDirective,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  const printer = ts.createPrinter({
    removeComments: true,
    newLine: ts.NewLineKind.LineFeed,
  });

  return printer.printFile(sourceFile);
}

let failed = false;

for (const pair of config.pairs) {
  const reactSource = readFileSync(path.join(repoRoot, pair.react), "utf8");
  const nextSource = readFileSync(path.join(repoRoot, pair.next), "utf8");
  const reactNormalized = normalize(reactSource);
  const nextNormalized = normalize(nextSource);

  if (reactNormalized !== nextNormalized) {
    failed = true;
    console.error(`[isomorphic-drift] 语义差异: ${pair.react} ↔ ${pair.next}`);
  }
}

if (failed) {
  console.error(
    "[isomorphic-drift] 请同步两端实现，或经评审后调整 scripts/isomorphic-drift.json 白名单。",
  );
  process.exit(1);
}

console.log(`[isomorphic-drift] ${config.pairs.length} 组同构文件语义一致。`);
