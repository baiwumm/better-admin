// 置顶加载 .env：client.ts 在模块加载期即读取 process.env.DATABASE_URL，
// 必须保证 env 先于任何业务模块被求值。
import 'dotenv/config';
import 'reflect-metadata';
import { hash } from 'bcrypt';
import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { db } from './client';
import {
  users,
  roles,
  menus,
  userRoles,
  roleMenus,
  dictTypes,
  dictItems,
} from './schema';
import { SUPER_ADMIN_BITS, Permissions, SUPER_ADMIN_ROLE_CODE } from './schema/permissions.enum';

/**
 * Phase 2 初始化种子脚本（详见 database-design.md §4 与 §6）
 *
 * 超级管理员防御逻辑：
 * - super_admin 角色权限位使用 SUPER_ADMIN_BITS（-1n，bigint 全 1 掩码），
 *   禁止硬编码具体数值（如 127）。hasPermission 守卫中识别 -1n 为全量权限，
 *   确保后续新增权限点时无需修改种子数据。
 * - role_menus 插入时 permissions 使用 SUPER_ADMIN_BITS（全量位），
 *   而非硬编码的子集数值。
 * - admin 用户密码使用 bcrypt 哈希，读取环境变量 SEED_ADMIN_PASSWORD（缺省 admin123）。
 */

const SEED_ADMIN_PASSWORD = process.env.SEED_ADMIN_PASSWORD ?? 'admin123';
const BCRYPT_ROUNDS = 10;

/**
 * 幂等取 id：按业务键查询，缺则插入（随机 id），返回库内真实 id。
 * 已有数据的库上重跑 seed 时 onConflictDoNothing 会跳过插入，
 * 随机 id 不落库，后续引用将触发外键违规——所有「先插后引」的实体必须经此解析。
 */
async function resolveSeedId(
  query: () => Promise<{ id: string } | undefined>,
  insert: () => Promise<{ id: string }>,
): Promise<string> {
  const existing = await query();
  if (existing) return existing.id;
  const row = await insert();
  return row.id;
}

type SeedTransaction = Parameters<Parameters<typeof db.transaction>[0]>[0];

async function seed(tx: SeedTransaction, passwordHash: string) {
  // ---------- 角色（按 code 幂等） ----------
  const superAdminRoleId = await resolveSeedId(
    async () => {
      const [row] = await tx
        .select({ id: roles.id })
        .from(roles)
        .where(eq(roles.code, SUPER_ADMIN_ROLE_CODE))
        .limit(1);
      return row;
    },
    async () => {
      const [row] = await tx
        .insert(roles)
        .values({
          id: nanoid(),
          name: '超级管理员',
          code: SUPER_ADMIN_ROLE_CODE,
          description: '全量权限，系统内置',
          enabled: true,
          sort: 0,
        })
        .returning({ id: roles.id });
      return row;
    },
  );

  // admin 角色当前无绑定引用，仍需保证存在（保留解析调用触发插入）
  await resolveSeedId(
    async () => {
      const [row] = await tx
        .select({ id: roles.id })
        .from(roles)
        .where(eq(roles.code, 'admin'))
        .limit(1);
      return row;
    },
    async () => {
      const [row] = await tx
        .insert(roles)
        .values({
          id: nanoid(),
          name: '管理员',
          code: 'admin',
          description: '常规管理权限',
          enabled: true,
          sort: 1,
        })
        .returning({ id: roles.id });
      return row;
    },
  );

  // ---------- 用户（admin / 密码 bcrypt 哈希） ----------
  // 已有 admin 的库上重跑 seed 时插入被跳过，必须查回真实 id，
  // 否则后续 user_roles 引用随机 id 触发外键违规
  const adminUserId = nanoid();

  const [adminInsertRow] = await tx
    .insert(users)
    .values({
      id: adminUserId,
      username: 'admin',
      email: 'admin@better-admin.cc',
      passwordHash,
      displayName: '管理员',
      status: 'active',
    })
    .onConflictDoNothing()
    .returning({ id: users.id });

  const adminResolvedId =
    adminInsertRow?.id ??
    (
      await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.username, 'admin'))
        .limit(1)
    )[0]?.id;

  if (!adminResolvedId) {
    throw new Error('[seed] admin 用户缺失且插入失败');
  }

  // 关联 admin → super_admin
  await tx
    .insert(userRoles)
    .values({ userId: adminResolvedId, roleId: superAdminRoleId })
    .onConflictDoNothing();

  // ---------- 菜单树（按 i18nKey 幂等：已有数据的库重跑时查回真实 id） ----------
  // 菜单声明可用按钮位（全量位：搜索/新增/编辑/删除/批量删/新增子级/重置/重置密码）
  const menuFullBits =
    Permissions.SEARCH.bits |
    Permissions.ADD.bits |
    Permissions.EDIT.bits |
    Permissions.DELETE.bits |
    Permissions.BATCH_DELETE.bits |
    Permissions.ADD_CHILD.bits |
    Permissions.RESET.bits |
    Permissions.RESET_PASSWORD.bits;

  // 菜单授权（GRANT）仅角色管理页使用：只有角色管理菜单声明该位
  const rolesMenuBits = menuFullBits | Permissions.GRANT.bits;

  // 通讯录 Excel 导出仅通讯录页使用：只有人员通讯录菜单声明该位
  const directoryMenuBits = menuFullBits | Permissions.EXPORT.bits;

  type MenuInsertValues = Omit<typeof menus.$inferInsert, 'id' | 'i18nKey'>;

  const resolveMenu = (i18nKey: string, values: MenuInsertValues) =>
    resolveSeedId(
      async () => {
        const [row] = await tx
          .select({ id: menus.id })
          .from(menus)
          .where(eq(menus.i18nKey, i18nKey))
          .limit(1);
        return row;
      },
      async () => {
        const [row] = await tx
          .insert(menus)
          .values({ ...values, i18nKey, id: nanoid() })
          .returning({ id: menus.id });
        return row;
      },
    );

  // 系统管理（用户 / 角色 / 权限 / 菜单 / 字典 / 日志）
  // 一级目录无路由：必须用 null 而非空串——menus_to_unique 唯一索引仅豁免 NULL，
  // 两个 to:'' 会撞唯一冲突（生产库一级菜单实际形态即为 NULL）
  const mSystem = await resolveMenu('menu.system', {
    label: '系统管理',
    icon: 'settings-2',
    to: null,
    parentId: null,
    sort: 1,
    enabled: true,
    permissions: 0n,
  });
  const mUsers = await resolveMenu('menu.users', {
    label: '用户管理',
    icon: 'users',
    to: '/settings/users',
    parentId: mSystem,
    sort: 0,
    enabled: true,
    permissions: menuFullBits,
  });
  const mRoles = await resolveMenu('menu.roles', {
    label: '角色管理',
    icon: 'shield',
    to: '/settings/roles',
    parentId: mSystem,
    sort: 1,
    enabled: true,
    permissions: rolesMenuBits,
  });
  const mPermissions = await resolveMenu('menu.permissions', {
    label: '权限管理',
    icon: 'key-round',
    to: '/settings/permissions',
    parentId: mSystem,
    sort: 2,
    enabled: true,
    permissions: menuFullBits,
  });
  const mMenus = await resolveMenu('menu.menus', {
    label: '菜单管理',
    icon: 'menu',
    to: '/settings/menus',
    parentId: mSystem,
    sort: 3,
    enabled: true,
    permissions: menuFullBits,
  });
  const mDicts = await resolveMenu('menu.dicts', {
    label: '字典管理',
    icon: 'book-text',
    to: '/settings/dicts',
    parentId: mSystem,
    sort: 4,
    enabled: true,
    permissions: menuFullBits,
  });
  const mLogs = await resolveMenu('menu.logs', {
    label: '日志管理',
    icon: 'scroll-text',
    to: '/settings/logs',
    parentId: mSystem,
    sort: 5,
    enabled: true,
    permissions: menuFullBits,
  });
  // 组织中心（v1.6.0 阶段 1：组织管理；阶段 2：岗位管理 / 人员通讯录；阶段 3：公告管理）
  const mOrg = await resolveMenu('menu.org', {
    label: '组织中心',
    icon: 'building-2',
    to: null,
    parentId: null,
    sort: 2,
    enabled: true,
    keepAlive: false,
    permissions: 0n,
  });
  const mDepts = await resolveMenu('menu.depts', {
    label: '组织管理',
    icon: 'network',
    to: '/org/depts',
    parentId: mOrg,
    sort: 0,
    enabled: true,
    permissions: menuFullBits,
  });
  const mPosts = await resolveMenu('menu.posts', {
    label: '岗位管理',
    icon: 'briefcase',
    to: '/org/posts',
    parentId: mOrg,
    sort: 1,
    enabled: true,
    permissions: menuFullBits,
  });
  const mDirectory = await resolveMenu('menu.directory', {
    label: '人员通讯录',
    icon: 'book-user',
    to: '/org/directory',
    parentId: mOrg,
    sort: 2,
    enabled: true,
    permissions: directoryMenuBits,
  });
  const mNotices = await resolveMenu('menu.notices', {
    label: '公告管理',
    icon: 'megaphone',
    to: '/org/notices',
    parentId: mOrg,
    sort: 3,
    enabled: true,
    permissions: menuFullBits,
  });
  // 组织架构图谱（阶段 4：React Flow 只读可视化，复用组织树接口）
  const mOrgChart = await resolveMenu('menu.org-chart', {
    label: '架构图谱',
    icon: 'git-fork',
    to: '/org/chart',
    parentId: mOrg,
    sort: 4,
    enabled: true,
    permissions: menuFullBits,
  });
  // 异常页（顶级菜单，纯演示页面：无按钮位、不缓存）
  const mException = await resolveMenu('menu.exception', {
    label: '异常页',
    icon: 'shield-alert',
    to: null,
    parentId: null,
    sort: 2,
    enabled: true,
    permissions: 0n,
  });
  const mException403 = await resolveMenu('menu.exception.403', {
    label: '403',
    icon: 'shield-x',
    to: '/exception/403',
    parentId: mException,
    sort: 0,
    enabled: true,
    keepAlive: false,
    permissions: 0n,
  });
  const mException404 = await resolveMenu('menu.exception.404', {
    label: '404',
    icon: 'file-question',
    to: '/exception/404',
    parentId: mException,
    sort: 1,
    enabled: true,
    keepAlive: false,
    permissions: 0n,
  });
  const mException500 = await resolveMenu('menu.exception.500', {
    label: '500',
    icon: 'server-crash',
    to: '/exception/500',
    parentId: mException,
    sort: 2,
    enabled: true,
    keepAlive: false,
    permissions: 0n,
  });

  // 演示场（Playground，10 个演示页：纯展示页 permissions = 0，页面 keepAlive 开启）
  const mPlayground = await resolveMenu('menu.playground', {
    label: '演示场',
    icon: 'flask-conical',
    to: null,
    parentId: null,
    sort: 3,
    enabled: true,
    permissions: 0n,
  });
  const mPlaygroundCodeBlock = await resolveMenu('menu.playground.codeBlock', {
    label: '代码块',
    icon: 'square-code',
    to: '/playground/code-block',
    parentId: mPlayground,
    sort: 0,
    enabled: true,
    keepAlive: true,
    permissions: 0n,
  });
  const mPlaygroundCountTo = await resolveMenu('menu.playground.countTo', {
    label: '数字动画',
    icon: 'hash',
    to: null,
    parentId: mPlayground,
    sort: 1,
    enabled: true,
    permissions: 0n,
  });
  const mPlaygroundNumberFlow = await resolveMenu('menu.playground.numberFlow', {
    label: 'Number Flow',
    icon: 'arrow-up-1-0',
    to: '/playground/count-to/number-flow',
    parentId: mPlaygroundCountTo,
    sort: 0,
    enabled: true,
    keepAlive: true,
    permissions: 0n,
  });
  const mPlaygroundAnimatedCounter = await resolveMenu('menu.playground.animatedCounter', {
    label: 'Animated Counter',
    icon: 'tally-5',
    to: '/playground/count-to/animated-counter',
    parentId: mPlaygroundCountTo,
    sort: 1,
    enabled: true,
    keepAlive: true,
    permissions: 0n,
  });
  const mPlaygroundAiKit = await resolveMenu('menu.playground.aiKit', {
    label: 'Ai Kit',
    icon: 'sparkles',
    to: null,
    parentId: mPlayground,
    sort: 2,
    enabled: true,
    permissions: 0n,
  });
  const mPlaygroundFluidOrb = await resolveMenu('menu.playground.fluidOrb', {
    label: 'Fluid Orb',
    icon: 'orbit',
    to: '/playground/ai-kit/fluid-orb',
    parentId: mPlaygroundAiKit,
    sort: 0,
    enabled: true,
    keepAlive: true,
    permissions: 0n,
  });
  const mPlaygroundGridReveal = await resolveMenu('menu.playground.gridReveal', {
    label: 'Grid Reveal',
    icon: 'grid-2x2',
    to: '/playground/ai-kit/grid-reveal',
    parentId: mPlaygroundAiKit,
    sort: 1,
    enabled: true,
    keepAlive: true,
    permissions: 0n,
  });
  const mPlaygroundMatrixOrb = await resolveMenu('menu.playground.matrixOrb', {
    label: 'Matrix Orb',
    icon: 'atom',
    to: '/playground/ai-kit/matrix-orb',
    parentId: mPlaygroundAiKit,
    sort: 2,
    enabled: true,
    keepAlive: true,
    permissions: 0n,
  });
  const mPlaygroundGithubActivity = await resolveMenu('menu.playground.githubActivity', {
    label: 'GitHub Activity',
    icon: 'calendar-days',
    to: '/playground/github-activity',
    parentId: mPlayground,
    sort: 3,
    enabled: true,
    keepAlive: true,
    permissions: 0n,
  });
  const mPlaygroundThemeSwitchAnimation = await resolveMenu('menu.playground.themeSwitchAnimation', {
    label: '主题切换动画',
    icon: 'sun-moon',
    to: '/playground/theme-switch-animation',
    parentId: mPlayground,
    sort: 4,
    enabled: true,
    keepAlive: true,
    permissions: 0n,
  });
  const mPlaygroundLoaders = await resolveMenu('menu.playground.loaders', {
    label: '加载动画',
    icon: 'loader-circle',
    to: '/playground/loaders',
    parentId: mPlayground,
    sort: 5,
    enabled: true,
    keepAlive: true,
    permissions: 0n,
  });
  const mPlaygroundOkrTree = await resolveMenu('menu.playground.okrTree', {
    label: '组织架构树',
    icon: 'workflow',
    to: '/playground/okr-tree',
    parentId: mPlayground,
    sort: 6,
    enabled: true,
    keepAlive: true,
    permissions: 0n,
  });

  // ---------- 角色菜单授权 ----------
  // 关键防御：使用 SUPER_ADMIN_BITS（全量位 -1n），禁止硬编码 127。
  // super_admin 对所有菜单拥有全量授权位。
  const allMenuIds = [
    mSystem,
    mUsers,
    mRoles,
    mPermissions,
    mMenus,
    mDicts,
    mLogs,
    mOrg,
    mDepts,
    mPosts,
    mDirectory,
    mNotices,
    mOrgChart,
    mException,
    mException403,
    mException404,
    mException500,
    mPlayground,
    mPlaygroundCodeBlock,
    mPlaygroundCountTo,
    mPlaygroundNumberFlow,
    mPlaygroundAnimatedCounter,
    mPlaygroundAiKit,
    mPlaygroundFluidOrb,
    mPlaygroundGridReveal,
    mPlaygroundMatrixOrb,
    mPlaygroundGithubActivity,
    mPlaygroundThemeSwitchAnimation,
    mPlaygroundLoaders,
    mPlaygroundOkrTree,
  ];
  await tx
    .insert(roleMenus)
    .values(
      allMenuIds.map((menuId) => ({
        roleId: superAdminRoleId,
        menuId,
        // 全量位：新增权限点时此种子自动覆盖，无需改数据
        permissions: SUPER_ADMIN_BITS,
      })),
    )
    .onConflictDoNothing();

  // ---------- 字典初值 ----------
  await tx
    .insert(dictTypes)
    .values([
      {
        id: nanoid(),
        code: 'user_status',
        name: '用户状态',
        description: '用户启用/停用状态',
      },
      {
        id: nanoid(),
        code: 'log_type',
        name: '日志类型',
        description: '日志 type 分类',
      },
      {
        id: nanoid(),
        code: 'notice_status',
        name: '公告状态',
        description: '公告 status 分类（draft/published/withdrawn）',
      },
    ])
    .onConflictDoNothing();

  await tx
    .insert(dictItems)
    .values([
      {
        id: nanoid(),
        typeCode: 'user_status',
        value: 'active',
        label: '启用',
        i18nKey: 'dict.user_status.active',
        sort: 0,
        enabled: true,
      },
      {
        id: nanoid(),
        typeCode: 'user_status',
        value: 'disabled',
        label: '停用',
        i18nKey: 'dict.user_status.disabled',
        sort: 1,
        enabled: true,
      },
      {
        id: nanoid(),
        typeCode: 'log_type',
        value: 'operation',
        label: '操作日志',
        i18nKey: 'dict.log_type.operation',
        sort: 0,
        enabled: true,
      },
      {
        id: nanoid(),
        typeCode: 'log_type',
        value: 'login',
        label: '登录日志',
        i18nKey: 'dict.log_type.login',
        sort: 1,
        enabled: true,
      },
      {
        id: nanoid(),
        typeCode: 'log_type',
        value: 'api',
        label: 'API 日志',
        i18nKey: 'dict.log_type.api',
        sort: 2,
        enabled: true,
      },
      {
        id: nanoid(),
        typeCode: 'log_type',
        value: 'error',
        label: '错误日志',
        i18nKey: 'dict.log_type.error',
        sort: 3,
        enabled: true,
      },
      {
        id: nanoid(),
        typeCode: 'notice_status',
        value: 'draft',
        label: '草稿',
        i18nKey: 'dict.notice_status.draft',
        sort: 0,
        enabled: true,
      },
      {
        id: nanoid(),
        typeCode: 'notice_status',
        value: 'published',
        label: '已发布',
        i18nKey: 'dict.notice_status.published',
        sort: 1,
        enabled: true,
      },
      {
        id: nanoid(),
        typeCode: 'notice_status',
        value: 'withdrawn',
        label: '已撤回',
        i18nKey: 'dict.notice_status.withdrawn',
        sort: 2,
        enabled: true,
      },
    ])
    .onConflictDoNothing();

  console.log('[seed] Phase 2 种子数据写入完成。');
}

async function runSeed() {
  // bcrypt 计算不占数据库事务，避免哈希期间无谓持锁。
  const passwordHash = await hash(SEED_ADMIN_PASSWORD, BCRYPT_ROUNDS);
  await db.transaction((tx) => seed(tx, passwordHash));
}

runSeed()
  .then(() => process.exit(0))
  .catch((err) => {
     
    console.error('[seed] 种子写入失败:', err);
    process.exit(1);
  });
