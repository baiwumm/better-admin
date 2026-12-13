/**
 * 契约测试目标解析。
 *
 * CI 由 contract job 注入 CONTRACT_TARGETS（JSON 数组，每项 {name, main, guard}）；
 * 本机缺省只对 Nest 本地实例跑（`pnpm test` 于 tests/ 下可直接执行子集），
 * 完整三目标靠 CI 迭代（计划 §10 第 12 项）。
 */
export interface ContractTarget {
  name: string;
  /** 主实例 base URL（含 /api 前缀；DEMO_MODE=false、限流关） */
  main: string;
  /** 守卫实例 base URL（DEMO_MODE=true；Nest 另有限流开） */
  guard: string;
}

const DEFAULT_TARGETS: ContractTarget[] = [
  { name: 'nest', main: 'http://localhost:3010/api', guard: 'http://localhost:3011/api' },
];

function parseTargets(): ContractTarget[] {
  const raw = process.env.CONTRACT_TARGETS;
  if (!raw) return DEFAULT_TARGETS;
  const parsed = JSON.parse(raw) as ContractTarget[];
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('CONTRACT_TARGETS 必须是非空 JSON 数组');
  }
  for (const t of parsed) {
    if (!t.name || !t.main || !t.guard) {
      throw new Error(`CONTRACT_TARGETS 项缺少 name/main/guard：${JSON.stringify(t)}`);
    }
  }
  return parsed;
}

export const TARGETS: ContractTarget[] = parseTargets();

export const ADMIN_USER = process.env.CONTRACT_ADMIN_USER ?? 'admin';
/** 与 nest seed 的 SEED_ADMIN_PASSWORD 缺省一致（CI 环境不覆写） */
export const ADMIN_PASSWORD = process.env.CONTRACT_ADMIN_PASSWORD ?? 'admin123';

/** 守卫实例演示池用户口令（tests/contract/scripts/setup-contract-env.sh 里经 pgcrypto 写入） */
export const DEMO_PASSWORD = process.env.CONTRACT_DEMO_PASSWORD ?? 'DemoPass123';
export const DEMO_ADMIN_USERNAME = process.env.CONTRACT_DEMO_ADMIN_USER ?? 'contract_demo_admin';
export const DEMO_OTHER_USERNAME = process.env.CONTRACT_DEMO_OTHER_USER ?? 'contract_demo_other';
