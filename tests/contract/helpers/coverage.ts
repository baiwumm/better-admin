/**
 * 操作覆盖追踪：spec 内每次通过 hit() 记录已覆盖的 operationId。
 *
 * ⚠️ vitest 每个测试文件是独立的模块实例（模块级内存不跨文件），因此命中记录
 * **落盘**到 CONTRACT_COVERAGE_DIR（缺省 .coverage-tmp/），由 zz-coverage 收尾时
 * 聚合读取。文件顺序执行（vitest.config 的 fileParallelism: false），写入无竞争。
 *
 * 收尾对比契约 77 个操作，未覆盖且无豁免说明即失败（CASE-PLAN §5）。
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { contract } from './contract-schema';
import type { ContractTarget } from './env';

const COVERAGE_DIR = process.env.CONTRACT_COVERAGE_DIR ?? '.coverage-tmp';
const OUT = process.env.CONTRACT_COVERAGE_OUT ?? 'coverage-report.json';

function allOperationIds(): string[] {
  const ids: string[] = [];
  for (const item of Object.values(contract.paths)) {
    for (const m of ['get', 'post', 'put', 'delete', 'patch'] as const) {
      const op = item[m];
      if (op && op.operationId) ids.push(op.operationId);
    }
  }
  return ids;
}

function readTargetHits(targetName: string): Set<string> {
  try {
    const raw = readFileSync(join(COVERAGE_DIR, `${targetName}.json`), 'utf8');
    return new Set(JSON.parse(raw) as string[]);
  } catch {
    return new Set();
  }
}

export function hit(target: ContractTarget, operationId: string): void {
  const ids = readTargetHits(target.name);
  if (!ids.has(operationId)) {
    ids.add(operationId);
    mkdirSync(COVERAGE_DIR, { recursive: true });
    writeFileSync(join(COVERAGE_DIR, `${target.name}.json`), JSON.stringify([...ids].sort()), 'utf8');
  }
}

/** X4：/health 为 Nest 保活专用，契约明示 Next / Nuxt 不做对等实现（CASE-PLAN §2 豁免清单） */
const TARGET_UNCOVERED_ALLOWED: Record<string, string[]> = {
  nest: [],
  next: ['getHealth'],
  nuxt: ['getHealth'],
};

/** 收尾校验 + 生成机器可读报告（CI 产出 coverage-report.json） */
export function finalizeCoverage(): void {
  const all = allOperationIds();
  const report: Record<string, { covered: string[]; uncovered: string[] }> = {};
  const problems: string[] = [];

  let targetFiles: string[] = [];
  try {
    targetFiles = readdirSync(COVERAGE_DIR).filter((f) => f.endsWith('.json'));
  } catch {
    targetFiles = [];
  }
  if (targetFiles.length === 0) {
    problems.push('没有任何目标产生覆盖记录——检查 CONTRACT_TARGETS 与 spec 是否真正跑起来');
  }

  for (const file of targetFiles) {
    const target = file.replace(/\.json$/, '');
    const hits = readTargetHits(target);
    const covered = all.filter((id) => hits.has(id));
    const uncovered = all.filter((id) => !hits.has(id));
    const allowed = TARGET_UNCOVERED_ALLOWED[target] ?? [];
    const unexplained = uncovered.filter((id) => !allowed.includes(id));
    report[target] = { covered, uncovered };
    if (unexplained.length > 0) {
      problems.push(`${target}: ${unexplained.length} 个操作未覆盖且无豁免说明：${unexplained.join(', ')}`);
    }
  }

  writeFileSync(OUT, JSON.stringify({ contractVersion: contract.info.version, ...report }, null, 2), 'utf8');
  console.log(
    `[coverage] 报告已写入 ${OUT}：${Object.entries(report)
      .map(([t, r]) => `${t}=${r.covered.length}/${all.length}`)
      .join(' ')}`,
  );
  if (problems.length > 0) {
    throw new Error(`契约操作覆盖不完整：\n${problems.join('\n')}`);
  }
}
