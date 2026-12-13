/**
 * 操作覆盖追踪：spec 内每次通过 hit() 记录已覆盖的 operationId，
 * zz-coverage.spec.ts 收尾时对比契约 77 个操作，未覆盖且无豁免说明即失败
 * （CASE-PLAN §5：覆盖报告里不允许出现未说明的未覆盖操作）。
 */
import { contract } from './contract-schema';
import type { ContractTarget } from './env';

const hitByTarget = new Map<string, Set<string>>();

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

export function hit(target: ContractTarget, operationId: string): void {
  let set = hitByTarget.get(target.name);
  if (!set) {
    set = new Set();
    hitByTarget.set(target.name, set);
  }
  set.add(operationId);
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
  if (hitByTarget.size === 0) {
    problems.push('没有任何目标产生覆盖记录——检查 CONTRACT_TARGETS 与 spec 是否真正跑起来');
  }
  for (const [target, hits] of hitByTarget) {
    const covered = all.filter((id) => hits.has(id));
    const uncovered = all.filter((id) => !hits.has(id));
    const allowed = TARGET_UNCOVERED_ALLOWED[target] ?? [];
    const unexplained = uncovered.filter((id) => !allowed.includes(id));
    report[target] = { covered, uncovered };
    if (unexplained.length > 0) {
      problems.push(`${target}: ${unexplained.length} 个操作未覆盖且无豁免说明：${unexplained.join(', ')}`);
    }
  }
  const { writeFileSync } = require('node:fs') as typeof import('node:fs');
  const out = process.env.CONTRACT_COVERAGE_OUT ?? 'coverage-report.json';
  writeFileSync(out, JSON.stringify({ contractVersion: contract.info.version, ...report }, null, 2));
  console.log(`[coverage] 报告已写入 ${out}：${Object.entries(report).map(([t, r]) => `${t}=${r.covered.length}/${all.length}`).join(' ')}`);
  if (problems.length > 0) {
    throw new Error(`契约操作覆盖不完整：\n${problems.join('\n')}`);
  }
}
