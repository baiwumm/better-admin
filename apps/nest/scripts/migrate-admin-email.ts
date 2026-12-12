import 'dotenv/config';
import 'reflect-metadata';
import { and, eq, isNull, ne } from 'drizzle-orm';
import { db } from '../src/db/client';
import { users } from '../src/db/schema';

/**
 * 幂等迁移：内置 admin 用户的邮箱随项目域名迁移改为 better-admin.cc。
 *
 * 背景：seed 对 admin 用户用 onConflictDoNothing()——已有 admin 的库重跑 seed 会跳过
 * 插入，改 seed.ts 只影响新建库（e2e 每次 rebuild，自动是新值），线上库的这一行需本
 * 脚本修正。演示模式（DEMO_MODE=true）的全局只读守卫又拦住了后台改邮箱的接口
 * （PUT /account/email 不在白名单），所以无法在界面上改。
 *
 * 行为（重复执行结果不变，幂等）：
 * 1. 按 username='admin' 且未软删除查用户，缺失即报错（seed 未执行）；
 * 2. 邮箱已是目标值 → 跳过；
 * 3. 目标邮箱已被其他未删除用户占用 → 报错中止（users_email_unique_active 部分唯一索引）；
 * 4. 邮箱仍为旧值 → 更新；
 * 5. 邮箱是其他取值（已被人工改过）→ 不改动并报错，由人工决定。
 *
 * 执行（apps/nest 下；线上经 Infisical 注入，见 AGENTS.md §9）：
 *   infisical run --env prod --path /shared --path /nest -- pnpm tsx scripts/migrate-admin-email.ts
 */

const TAG = '[migrate-admin-email]';

const ADMIN_USERNAME = 'admin';
const OLD_EMAIL = 'admin@baiwumm.com';
const NEW_EMAIL = 'admin@better-admin.cc';

async function main() {
  // 1. 定位内置 admin（仅未软删除记录）
  const [admin] = await db
    .select({ id: users.id, email: users.email })
    .from(users)
    .where(and(eq(users.username, ADMIN_USERNAME), isNull(users.deletedAt)))
    .limit(1);
  if (!admin) {
    throw new Error(`${TAG} 未找到用户「${ADMIN_USERNAME}」，请先执行 db:seed。`);
  }

  // 2. 已是目标值
  if (admin.email === NEW_EMAIL) {
    console.log(`${TAG} admin 邮箱已是 ${NEW_EMAIL}，无需处理。`);
    return;
  }

  // 3. 目标邮箱未被其他未删除用户占用（占用时硬写会触发部分唯一索引）
  const [conflict] = await db
    .select({ id: users.id, username: users.username })
    .from(users)
    .where(
      and(
        eq(users.email, NEW_EMAIL),
        isNull(users.deletedAt),
        ne(users.id, admin.id),
      ),
    )
    .limit(1);
  if (conflict) {
    throw new Error(
      `${TAG} 目标邮箱 ${NEW_EMAIL} 已被用户「${conflict.username}」占用，未做改动。`,
    );
  }

  // 4. 仅当邮箱仍为旧值时更新；其他取值说明已被人工改过，不擅自覆盖
  if (admin.email !== OLD_EMAIL) {
    throw new Error(
      `${TAG} admin 邮箱为「${admin.email}」，既非旧值也非目标值，未做改动；请人工确认。`,
    );
  }

  await db
    .update(users)
    .set({ email: NEW_EMAIL })
    .where(eq(users.id, admin.id));
  console.log(`${TAG} admin 邮箱已由 ${OLD_EMAIL} 更新为 ${NEW_EMAIL}。`);
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(`${TAG} 失败:`, err);
    process.exit(1);
  });
