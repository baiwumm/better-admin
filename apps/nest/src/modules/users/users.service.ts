import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, count, desc, eq, inArray, isNull, ne, sql, type SQL } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import { db } from '@/db/client';
import {
  users,
  userRoles,
  roles,
  roleMenus,
  logs,
  refreshTokens,
  userPosts,
  posts,
  depts,
} from '@/db/schema';
import { SUPER_ADMIN_ROLE_CODE } from '@/db/schema/permissions.enum';
import { assertValidDeptId, assertValidPostIds, type DbOrTx } from '@/modules/org/org-views';
import {
  assertPasswordNotContainingUsername,
  assertPasswordNotSameAsCurrent,
} from '@/common/validators/password-policy';
import * as bcrypt from 'bcrypt';
import { CreateUserDto } from './dto/user-create.dto';
import { UpdateUserDto } from './dto/user-update.dto';
import { UserQueryDto } from './dto/user-query.dto';

/** 用户关联的角色视图（roles 表字段子集） */
export type UserRoleView = {
  id: string;
  name: string;
  code: string;
};

/** 用户关联的岗位视图（v1.6.0 组织中心；posts 表字段子集） */
export type UserPostView = {
  id: string;
  name: string;
  category: string;
  /** 是否主岗 */
  isMain: boolean;
};

/** 对外返回的用户视图（不含 passwordHash） */
export type UserView = {
  id: string;
  username: string;
  email: string;
  displayName: string;
  avatar: string | null;
  /** 电话（v1.5.0） */
  phone: string | null;
  /** 个人标签（v1.5.0） */
  tags: string[] | null;
  /** 个人网站裸域名（v1.5.2，管理端只读展示） */
  website: string | null;
  /** GitHub 用户名裸值（v1.5.2，管理端只读展示） */
  githubUsername: string | null;
  /** X（Twitter）用户名裸值（v1.5.2，管理端只读展示） */
  xUsername: string | null;
  /** 所属组织 ID / 名称（v1.6.0 组织中心，可空） */
  deptId: string | null;
  deptName: string | null;
  /** 工号（v1.6.0，可空） */
  employeeNo: string | null;
  /** 入职日期（v1.6.0，YYYY-MM-DD，可空） */
  entryDate: string | null;
  /** 在职状态（v1.6.0；存量 NULL 按在职输出） */
  employmentStatus: 'employed' | 'resigned';
  /** 性别（v1.6.0 阶段 2 补充；male 男 / female 女，null = 未设置） */
  gender: 'male' | 'female' | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  /** 用户关联的角色（多对多，经 user_roles 联查） */
  roles: UserRoleView[];
  /** 用户关联的岗位（多对多 + 主岗标记，经 user_posts 联查） */
  posts: UserPostView[];
};

const SORTABLE_COLUMNS: Record<string, PgColumn> = {
  id: users.id,
  username: users.username,
  email: users.email,
  displayName: users.displayName,
  employeeNo: users.employeeNo,
  entryDate: users.entryDate,
  employmentStatus: users.employmentStatus,
  status: users.status,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
};

/** 用户对外查询投影：显式排除密码、令牌版本与软删标记，避免内部列进入缓冲区。 */
const USER_COLUMNS = {
  id: users.id,
  username: users.username,
  email: users.email,
  displayName: users.displayName,
  avatar: users.avatar,
  phone: users.phone,
  tags: users.tags,
  lastLoginAt: users.lastLoginAt,
  website: users.website,
  githubUsername: users.githubUsername,
  xUsername: users.xUsername,
  deptId: users.deptId,
  employeeNo: users.employeeNo,
  employmentStatus: users.employmentStatus,
  entryDate: users.entryDate,
  gender: users.gender,
  status: users.status,
  createdAt: users.createdAt,
  updatedAt: users.updatedAt,
};

type UserRow = Pick<typeof users.$inferSelect, keyof typeof USER_COLUMNS>;

/** 内置管理员用户名（seed 固定创建，见 src/db/seed.ts） */
const ADMIN_USERNAME = 'admin';

function toView(
  row: UserRow,
  extras?: { deptName: string | null; posts: UserPostView[] },
): Omit<UserView, 'roles'> {
  return {
    ...row,
    // 存量 employment_status 为 NULL 的按在职输出
    employmentStatus: row.employmentStatus === 'resigned' ? 'resigned' : 'employed',
    deptName: extras?.deptName ?? null,
    posts: extras?.posts ?? [],
  } as Omit<UserView, 'roles'>;
}

@Injectable()
export class UsersService {
  /**
   * v1.4.6 用户写操作保护（删除/停用/重置密码共用），对齐角色侧
   * SUPER_ADMIN_ROLE_PROTECTED（roles.service）：
   * 1. 不能操作当前登录用户本人 → 400 SELF_OPERATION_FORBIDDEN
   * 2. 内置 admin 用户 → 403 ADMIN_USER_PROTECTED
   * 3. 绑定 super_admin 角色的用户 → 403 SUPER_ADMIN_USER_PROTECTED；
   *    操作者本人也是 super_admin 时豁免（admin 用户受规则 2 绝对保护，
   *    超管账号不可能被删光，豁免不会锁死系统）
   */
  private async assertTargetOperable(
    target: { id: string; username: string },
    operatorId: string | null,
  ) {
    if (operatorId && target.id === operatorId) {
      throw new BadRequestException({
        code: 'SELF_OPERATION_FORBIDDEN',
        message: '不能操作当前登录用户',
      });
    }
    if (target.username === ADMIN_USERNAME) {
      throw new ForbiddenException({
        code: 'ADMIN_USER_PROTECTED',
        message: '系统内置管理员账号不可操作',
      });
    }
    const targetBound = await this.filterSuperAdminIds([target.id]);
    if (targetBound.size > 0) {
      const operatorBound = operatorId && (await this.filterSuperAdminIds([operatorId])).size > 0;
      if (!operatorBound) {
        throw new ForbiddenException({
          code: 'SUPER_ADMIN_USER_PROTECTED',
          message: '该用户绑定了超级管理员角色，不可操作',
        });
      }
    }
  }

  /** 批量版保护校验：任一目标命中规则即整体拒绝（与批量删的全有全无语义一致） */
  private async assertBatchOperable(
    targets: { id: string; username: string }[],
    operatorId: string | null,
  ) {
    if (operatorId && targets.some((t) => t.id === operatorId)) {
      throw new BadRequestException({
        code: 'SELF_OPERATION_FORBIDDEN',
        message: '不能操作当前登录用户',
      });
    }
    if (targets.some((t) => t.username === ADMIN_USERNAME)) {
      throw new ForbiddenException({
        code: 'ADMIN_USER_PROTECTED',
        message: '系统内置管理员账号不可操作',
      });
    }
    const superAdminIds = await this.filterSuperAdminIds(targets.map((t) => t.id));
    if (superAdminIds.size > 0) {
      const operatorBound = operatorId && (await this.filterSuperAdminIds([operatorId])).size > 0;
      if (!operatorBound) {
        throw new ForbiddenException({
          code: 'SUPER_ADMIN_USER_PROTECTED',
          message: '该用户绑定了超级管理员角色，不可操作',
        });
      }
    }
  }

  /** 查询 userIds 中绑定了 super_admin 角色的用户 id 集合（user_roles → roles） */
  private async filterSuperAdminIds(userIds: string[], client: DbOrTx = db): Promise<Set<string>> {
    if (userIds.length === 0) return new Set();
    const rows = await client
      .select({ userId: userRoles.userId })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(and(inArray(userRoles.userId, userIds), eq(roles.code, SUPER_ADMIN_ROLE_CODE)));
    return new Set(rows.map((r) => r.userId));
  }

  /** 校验 roleIds 中是否包含 super_admin 角色 */
  private async roleContainsSuperAdmin(roleIds: string[], client: DbOrTx): Promise<boolean> {
    if (roleIds.length === 0) return false;
    const rows = await client
      .select({ id: roles.id })
      .from(roles)
      .where(and(inArray(roles.id, roleIds), eq(roles.code, SUPER_ADMIN_ROLE_CODE)));
    return rows.length > 0;
  }

  /**
   * 角色分配边界（create/update 共用）：
   * 1. 非超管不能改变自己的角色集合，避免自我提升（集合不变允许）；
   * 2. 非超管不能分配 super_admin，也不能变更已绑定 super_admin 的用户角色；
   * 3. 非超管只能分配自身有效权限的子集（与登录时权限聚合同口径）。
   * 超管互操作豁免；最后一个活跃超管的不变量仍在 update 事务内单独校验。
   */
  private async assertRoleAssignmentAllowed(
    targetUserId: string | null,
    newRoleIds: string[],
    operatorId: string | null,
    client: DbOrTx,
  ) {
    const operatorIsSuperAdmin = operatorId
      ? (await this.filterSuperAdminIds([operatorId], client)).size > 0
      : false;
    if (operatorIsSuperAdmin) return;

    if (!operatorId) {
      throw new ForbiddenException({
        code: 'ROLE_ASSIGNMENT_FORBIDDEN',
        message: '无有效操作者权限',
      });
    }

    if (targetUserId === operatorId) {
      const existingRoles = await client
        .select({ roleId: userRoles.roleId })
        .from(userRoles)
        .where(eq(userRoles.userId, targetUserId));
      const existingRoleIds = new Set(existingRoles.map((role) => role.roleId));
      const nextRoleIds = new Set(newRoleIds);
      const unchanged =
        nextRoleIds.size === existingRoleIds.size &&
        [...nextRoleIds].every((roleId) => existingRoleIds.has(roleId));
      if (unchanged) return;

      throw new ForbiddenException({
        code: 'ROLE_ASSIGNMENT_FORBIDDEN',
        message: '不能修改自己的角色',
      });
    }

    const [addsSuperAdmin, targetIsSuperAdmin] = await Promise.all([
      this.roleContainsSuperAdmin(newRoleIds, client),
      targetUserId
        ? this.filterSuperAdminIds([targetUserId], client)
        : Promise.resolve(new Set<string>()),
    ]);
    if (addsSuperAdmin || targetIsSuperAdmin.size > 0) {
      throw new ForbiddenException({
        code: 'ROLE_ASSIGNMENT_FORBIDDEN',
        message: '不能分配超级管理员角色或变更超级管理员用户的角色',
      });
    }

    const [operatorBits, assignedBits] = await Promise.all([
      this.aggregateUserPermissions(operatorId, client),
      this.aggregateRolePermissions(newRoleIds, client),
    ]);
    if ((assignedBits & ~operatorBits) !== 0n) {
      throw new ForbiddenException({
        code: 'ROLE_ASSIGNMENT_FORBIDDEN',
        message: '不能授出操作者自身没有的有效权限',
      });
    }
  }

  /** 捕获用户写入的唯一索引或角色外键冲突，转换为业务错误。 */
  private handleWriteError(err: unknown): never {
    // drizzle 0.45 将 pg 错误包装为 DrizzleQueryError，原始错误的 constraint 挂在 cause 上
    const dbError = err as {
      constraint?: string;
      cause?: { constraint?: string };
    };
    const constraint = dbError?.constraint ?? dbError?.cause?.constraint ?? '';
    if (constraint.includes('user_roles_role_id_roles_id_fk')) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: '角色不存在或已停用',
      });
    }
    if (constraint.includes('username')) {
      throw new ConflictException({
        code: 'USERNAME_EXISTS',
        message: '用户名已存在',
      });
    }
    if (constraint.includes('email')) {
      throw new ConflictException({
        code: 'EMAIL_EXISTS',
        message: '邮箱已存在',
      });
    }
    throw err;
  }

  private async writeLog(action: string, operatorId: string | null, detail?: unknown) {
    try {
      await db.insert(logs).values({
        type: 'operation',
        action,
        userId: operatorId,
        detail: detail === undefined ? null : detail,
      });
    } catch (err) {
      console.error('[users] 写入日志失败:', err);
    }
  }

  /** 仅返回未软删的用户行（共用 WHERE 条件） */
  private activeWhere(extra?: SQL) {
    return extra ? and(isNull(users.deletedAt), extra) : isNull(users.deletedAt);
  }

  /**
   * 批量查询 userIds 的角色关联（user_roles → roles），
   * 返回 Map<userId, UserRoleView[]>。一次查询，避免 N+1。
   */
  private async loadRoles(userIds: string[]): Promise<Map<string, UserRoleView[]>> {
    if (userIds.length === 0) return new Map();
    const rows = await db
      .select({
        userId: userRoles.userId,
        roleId: roles.id,
        roleName: roles.name,
        roleCode: roles.code,
      })
      .from(userRoles)
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(inArray(userRoles.userId, userIds))
      // 与角色管理列表同口径：sort 大在前；名称字母序兜底
      .orderBy(desc(roles.sort), asc(roles.name));

    const map = new Map<string, UserRoleView[]>();
    for (const r of rows) {
      const list = map.get(r.userId) ?? [];
      list.push({ id: r.roleId, name: r.roleName, code: r.roleCode });
      map.set(r.userId, list);
    }
    return map;
  }

  /** 校验 roleIds 全部有效（存在且启用），存在无效 ID 时抛 VALIDATION_ERROR */
  private async assertValidRoleIds(roleIds: string[], client: DbOrTx) {
    if (roleIds.length === 0) return;
    const rows = await client
      .select({ id: roles.id })
      .from(roles)
      .where(and(inArray(roles.id, roleIds), eq(roles.enabled, true)))
      .orderBy(asc(roles.id))
      .for('update');
    const validIds = new Set(rows.map((r) => r.id));
    const invalid = roleIds.filter((id) => !validIds.has(id));
    if (invalid.length > 0) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: `角色不存在或已停用: ${invalid.join(', ')}`,
      });
    }
  }

  /** 聚合指定启用角色的有效权限位（与 AuthService 登录聚合同口径）。 */
  private async aggregateRolePermissions(roleIds: string[], client: DbOrTx): Promise<bigint> {
    if (roleIds.length === 0) return 0n;
    const rows = await client
      .select({ bits: roleMenus.permissions })
      .from(roleMenus)
      .innerJoin(roles, eq(roleMenus.roleId, roles.id))
      .where(and(inArray(roleMenus.roleId, roleIds), eq(roles.enabled, true)));
    return rows.reduce((bits, row) => bits | row.bits, 0n);
  }

  /** 聚合操作者所有启用角色的有效权限位。 */
  private async aggregateUserPermissions(userId: string, client: DbOrTx): Promise<bigint> {
    const rows = await client
      .select({ bits: roleMenus.permissions })
      .from(roleMenus)
      .innerJoin(userRoles, eq(roleMenus.roleId, userRoles.roleId))
      .innerJoin(roles, eq(userRoles.roleId, roles.id))
      .where(and(eq(userRoles.userId, userId), eq(roles.enabled, true)));
    return rows.reduce((bits, row) => bits | row.bits, 0n);
  }

  /** 批量查询 userIds 的岗位关联（user_posts → posts 未删除；v1.6.0 组织中心） */
  private async loadPosts(userIds: string[]): Promise<Map<string, UserPostView[]>> {
    if (userIds.length === 0) return new Map();
    const rows = await db
      .select({
        userId: userPosts.userId,
        postId: posts.id,
        postName: posts.name,
        postCategory: posts.category,
        isMain: userPosts.isMain,
      })
      .from(userPosts)
      .innerJoin(posts, and(eq(userPosts.postId, posts.id), isNull(posts.deletedAt)))
      .where(inArray(userPosts.userId, userIds))
      .orderBy(desc(userPosts.isMain), asc(posts.name));

    const map = new Map<string, UserPostView[]>();
    for (const r of rows) {
      const list = map.get(r.userId) ?? [];
      list.push({
        id: r.postId,
        name: r.postName,
        category: r.postCategory,
        isMain: r.isMain,
      });
      map.set(r.userId, list);
    }
    return map;
  }

  /** 批量查询 userIds 的所属组织名称（users.dept_id → depts 未删除） */
  private async loadDeptNames(userIds: string[]): Promise<Map<string, string | null>> {
    if (userIds.length === 0) return new Map();
    const rows = await db
      .select({ id: users.id, deptName: depts.name })
      .from(users)
      .leftJoin(depts, and(eq(users.deptId, depts.id), isNull(depts.deletedAt)))
      .where(inArray(users.id, userIds));
    const map = new Map<string, string | null>();
    for (const r of rows) map.set(r.id, r.deptName ?? null);
    return map;
  }

  /** 组织/岗位摘要批量装载（findAll / findOne / create / update 共用，避免 N+1） */
  private async loadOrgExtras(userIds: string[]) {
    const [postsMap, deptMap] = await Promise.all([
      this.loadPosts(userIds),
      this.loadDeptNames(userIds),
    ]);
    const map = new Map<string, { deptName: string | null; posts: UserPostView[] }>();
    for (const id of userIds) {
      map.set(id, {
        deptName: deptMap.get(id) ?? null,
        posts: postsMap.get(id) ?? [],
      });
    }
    return map;
  }

  /** 校验 mainPostId 必须在关联岗位列表中（v1.6.0；主岗至多一条由 isMain 唯一标记保证） */
  private assertValidMainPost(mainPostId: string | null | undefined, postIds: string[]) {
    if (mainPostId && !postIds.includes(mainPostId)) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: '主岗必须在关联岗位列表中',
      });
    }
  }

  async findAll(query: UserQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;

    const conditions = [isNull(users.deletedAt)];
    if (query.status) {
      conditions.push(eq(users.status, query.status));
    }
    const normalizedSearch = query.search?.trim();

    if (normalizedSearch) {
      const pattern = `%${normalizedSearch}%`;
      conditions.push(
        sql`(${users.username} ILIKE ${pattern} OR ${users.email} ILIKE ${pattern} OR ${users.displayName} ILIKE ${pattern})`,
      );
    }
    const where = and(...conditions);

    // 总数与数据页刻意分成两条自动提交查询：避免为一次列表读取长期持有事务快照。
    // 并发写入时 total 可能与当前页相差一行，属于可接受取舍。
    const [{ total }] = await db.select({ total: count() }).from(users).where(where);

    // 排序白名单，避免注入；次级 createdAt 降序 + id 兜底，主列即 createdAt 时不重复加
    const sortCol = query.sort && SORTABLE_COLUMNS[query.sort] ? query.sort : 'createdAt';
    const dir = query.order === 'asc' ? asc : desc;
    const orderBy = dir(SORTABLE_COLUMNS[sortCol]);

    const rows = await db
      .select(USER_COLUMNS)
      .from(users)
      .where(where)
      .orderBy(orderBy, ...(sortCol === 'createdAt' ? [] : [desc(users.createdAt)]), desc(users.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    // 批量加载角色与组织/岗位摘要（各一次查询，避免 N+1）
    const rolesMap = await this.loadRoles(rows.map((r) => r.id));
    const extras = await this.loadOrgExtras(rows.map((r) => r.id));

    return {
      data: rows.map((row) => ({
        ...toView(row, extras.get(row.id)),
        roles: rolesMap.get(row.id) ?? [],
      })),
      pagination: { page, pageSize, total },
    };
  }

  async findOne(id: string) {
    const [row] = await db
      .select(USER_COLUMNS)
      .from(users)
      .where(and(eq(users.id, id), isNull(users.deletedAt)))
      .limit(1);
    if (!row) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: '用户不存在',
      });
    }
    const rolesMap = await this.loadRoles([id]);
    const extras = await this.loadOrgExtras([id]);
    return {
      ...toView(row, extras.get(id)),
      roles: rolesMap.get(id) ?? [],
    };
  }

  async create(dto: CreateUserDto, operatorId: string | null) {
    // 密码策略跨字段项（v1.8.0）：初始密码不能包含 username（格式项已在 DTO 层校验）
    assertPasswordNotContainingUsername(dto.password, dto.username);

    const roleIds = dto.roleIds ?? [];

    // 组织中心关联校验（v1.6.0）：deptId 须存在且启用；postIds 全部有效；主岗须在 postIds 中
    if (dto.deptId) {
      await assertValidDeptId(dto.deptId);
    }
    const postIds = dto.postIds ?? [];
    await assertValidPostIds(postIds);
    this.assertValidMainPost(dto.mainPostId, postIds);

    const passwordHash = await bcrypt.hash(dto.password, 10);
    try {
      // 用户创建与角色/岗位关联必须原子：db.transaction
      const created = await db.transaction(async (tx) => {
        // 角色校验与写入同事务，并锁定候选角色行，避免停用/删除/改权竞态。
        await this.assertValidRoleIds(roleIds, tx);
        await this.assertRoleAssignmentAllowed(null, roleIds, operatorId, tx);

        const [row] = await tx
          .insert(users)
          .values({
            username: dto.username,
            email: dto.email,
            passwordHash,
            displayName: dto.displayName,
            avatar: dto.avatar ?? null,
            status: dto.status ?? 'active',
            deptId: dto.deptId ?? null,
            employeeNo: dto.employeeNo ?? null,
            entryDate: dto.entryDate ?? null,
            employmentStatus: dto.employmentStatus ?? null,
            gender: dto.gender ?? null,
          })
          .returning();

        if (roleIds.length > 0) {
          await tx.insert(userRoles).values(roleIds.map((roleId) => ({ userId: row.id, roleId })));
        }
        if (postIds.length > 0) {
          await tx.insert(userPosts).values(
            postIds.map((postId) => ({
              userId: row.id,
              postId,
              isMain: postId === (dto.mainPostId ?? null),
            })),
          );
        }
        return row;
      });

      await this.writeLog('user.create', operatorId, {
        id: created.id,
        username: created.username,
        roleIds,
        deptId: created.deptId,
        postIds,
      });

      // 统一走读路径组装：事务返回的是 insert ... returning() 的整行（含
      // password_hash / token_version / deleted_at 等内部列），直接 toView(...row)
      // 展开会把内部字段带进响应（A2 契约套件实测抓出的泄漏，见 GAP-REPORT §8.1）
      return this.findOne(created.id);
    } catch (err) {
      this.handleWriteError(err);
    }
  }

  async update(id: string, dto: UpdateUserDto, operatorId: string | null) {
    const existing = await db.query.users.findFirst({
      where: and(eq(users.id, id), isNull(users.deletedAt)),
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: '用户不存在',
      });
    }

    // v1.4.6 保护：编辑接口请求停用受保护用户时与 /status 端点同权拦截
    //（编辑邮箱/昵称等资料不受限）
    if (dto.status === 'disabled') {
      await this.assertTargetOperable(existing, operatorId);
    }

    // roleIds 为 undefined 表示「未修改角色」；为数组（含空数组）表示「全量替换」

    // 组织中心关联校验（v1.6.0）：postIds 全量替换语义同 roleIds；主岗须在列表中
    if (dto.deptId) {
      await assertValidDeptId(dto.deptId);
    }
    if (dto.postIds !== undefined) {
      await assertValidPostIds(dto.postIds);
      this.assertValidMainPost(dto.mainPostId, dto.postIds);
    }

    try {
      // 用户更新与角色/岗位关联全量替换必须原子：db.transaction
      await db.transaction(async (tx) => {
        // 先锁定目标用户，再读取其当前角色集合，串行化同一用户的自改/并发授权。
        const [lockedExisting] = await tx
          .select()
          .from(users)
          .where(and(eq(users.id, id), isNull(users.deletedAt)))
          .for('update');
        if (!lockedExisting) {
          throw new NotFoundException({
            code: 'USER_NOT_FOUND',
            message: '用户不存在',
          });
        }

        if (dto.roleIds !== undefined) {
          await this.assertValidRoleIds(dto.roleIds, tx);
          await this.assertRoleAssignmentAllowed(id, dto.roleIds, operatorId, tx);
        }

        // v1.9.0 super_admin 绑定不变量：移除绑定前锁定 super_admin 角色行
        // （串行化并发摘绑，关断校验 TOCTOU），校验除目标外仍有启用中的超管
        // 绑定——超管归零后所有加绑请求均被权限守卫拒绝、无自助恢复手段。
        // 停用用户不计入：无法登录即不具备超管能力（防「停用最后一个其他
        // 超管后自摘」绕过）。最后一个活跃超管必然是操作者本人，而本人
        // 删/停/重置已被 assertTargetOperable 规则 1 拦死，归零不可达
        if (dto.roleIds !== undefined) {
          const hasSuperAdminInNew = await this.roleContainsSuperAdmin(dto.roleIds, tx);
          const boundRows = await tx
            .select({ userId: userRoles.userId })
            .from(userRoles)
            .innerJoin(roles, eq(userRoles.roleId, roles.id))
            .where(and(eq(userRoles.userId, id), eq(roles.code, SUPER_ADMIN_ROLE_CODE)));

          if (boundRows.length > 0 && !hasSuperAdminInNew) {
            await tx
              .select({ id: roles.id })
              .from(roles)
              .where(eq(roles.code, SUPER_ADMIN_ROLE_CODE))
              .for('update');

            const activeOthers = await tx
              .select({ userId: userRoles.userId })
              .from(userRoles)
              .innerJoin(roles, eq(userRoles.roleId, roles.id))
              .innerJoin(users, eq(userRoles.userId, users.id))
              .where(
                and(
                  eq(roles.code, SUPER_ADMIN_ROLE_CODE),
                  eq(users.status, 'active'),
                  isNull(users.deletedAt),
                  ne(userRoles.userId, id),
                ),
              );

            if (activeOthers.length === 0) {
              throw new ForbiddenException({
                code: 'SUPER_ADMIN_LAST_PROTECTED',
                message: '系统至少保留一个启用中的超级管理员绑定',
              });
            }
          }
        }

        const [updated] = await tx
          .update(users)
          .set({
            email: dto.email ?? lockedExisting.email,
            displayName: dto.displayName ?? lockedExisting.displayName,
            avatar: dto.avatar === undefined ? lockedExisting.avatar : dto.avatar,
            status: dto.status ?? lockedExisting.status,
            deptId: dto.deptId === undefined ? lockedExisting.deptId : dto.deptId,
            employeeNo: dto.employeeNo === undefined ? lockedExisting.employeeNo : dto.employeeNo,
            entryDate: dto.entryDate === undefined ? lockedExisting.entryDate : dto.entryDate,
            employmentStatus:
              dto.employmentStatus === undefined
                ? lockedExisting.employmentStatus
                : dto.employmentStatus,
            gender: dto.gender === undefined ? lockedExisting.gender : dto.gender,
          })
          .where(eq(users.id, id))
          .returning();

        if (dto.roleIds !== undefined) {
          // 全量替换：删除旧关联 → 插入新关联（空数组即清空）
          await tx.delete(userRoles).where(eq(userRoles.userId, id));
          if (dto.roleIds.length > 0) {
            await tx
              .insert(userRoles)
              .values(dto.roleIds.map((roleId) => ({ userId: id, roleId })));
          }
        }
        if (dto.postIds !== undefined) {
          // 全量替换：空数组即清空岗位；mainPostId 为空则全部 isMain=false
          await tx.delete(userPosts).where(eq(userPosts.userId, id));
          if (dto.postIds.length > 0) {
            await tx.insert(userPosts).values(
              dto.postIds.map((postId) => ({
                userId: id,
                postId,
                isMain: postId === (dto.mainPostId ?? null),
              })),
            );
          }
        }
        return updated;
      });

      await this.writeLog('user.update', operatorId, {
        id,
        roleIds: dto.roleIds,
        deptId: dto.deptId,
        postIds: dto.postIds,
      });

      // 同上：事务 returning() 整行含内部列，统一走读路径组装（GAP-REPORT §8.1）
      return this.findOne(id);
    } catch (err) {
      this.handleWriteError(err);
    }
  }

  async remove(id: string, operatorId: string | null) {
    const existing = await db.query.users.findFirst({
      where: and(eq(users.id, id), isNull(users.deletedAt)),
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: '用户不存在',
      });
    }
    await this.assertTargetOperable(existing, operatorId);
    // 软删除同时清理角色/岗位绑定与托管会话：username 部分唯一索引（deleted_at IS NULL）
    // 允许同名新用户复用该名字，残留绑定会导致登录聚合误取幽灵用户的权限
    await db.transaction(async (tx) => {
      await tx.update(users).set({ deletedAt: new Date() }).where(eq(users.id, id));
      await tx.delete(userRoles).where(eq(userRoles.userId, id));
      await tx.delete(userPosts).where(eq(userPosts.userId, id));
      await tx.delete(refreshTokens).where(eq(refreshTokens.userId, id));
    });
    await this.writeLog('user.delete', operatorId, { id });
    return null;
  }

  /** 批量软删；部分 ID 无效或已删除时返回 400 INVALID_OPERATION */
  async batchRemove(ids: string[], operatorId: string | null) {
    if (!ids.length) {
      throw new BadRequestException({
        code: 'INVALID_OPERATION',
        message: '未提供有效的用户 ID',
      });
    }
    // 仅对「当前存在且未软删」的 ID 生效
    const existing = await db
      .select({ id: users.id, username: users.username })
      .from(users)
      .where(and(isNull(users.deletedAt), sql`${users.id} IN ${ids}`));

    const validIds = new Set(existing.map((r) => r.id));
    const invalid = ids.filter((id) => !validIds.has(id));
    if (invalid.length > 0) {
      throw new BadRequestException({
        code: 'INVALID_OPERATION',
        message: '部分用户 ID 无效或无权限操作',
      });
    }

    // v1.4.6 保护：任一目标命中规则即整体拒绝（全有全无）
    await this.assertBatchOperable(existing, operatorId);

    // 同 remove：软删除 + 清理角色/岗位绑定与托管会话（事务原子）
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ deletedAt: new Date() })
        .where(and(isNull(users.deletedAt), sql`${users.id} IN ${ids}`));
      await tx.delete(userRoles).where(sql`${userRoles.userId} IN ${ids}`);
      await tx.delete(userPosts).where(sql`${userPosts.userId} IN ${ids}`);
      await tx.delete(refreshTokens).where(sql`${refreshTokens.userId} IN ${ids}`);
    });
    await this.writeLog('user.batch_delete', operatorId, { ids });
    return null;
  }

  async resetPassword(id: string, newPassword: string, operatorId: string | null) {
    const existing = await db.query.users.findFirst({
      where: and(eq(users.id, id), isNull(users.deletedAt)),
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: '用户不存在',
      });
    }
    // v1.4.6 保护：不能重置自己/受保护用户的密码（本人改密走 Account 模块接口）
    await this.assertTargetOperable(existing, operatorId);
    // 密码策略跨字段项（v1.8.0）：不能包含目标用户名、不能与其当前密码相同（格式项已在 DTO 层校验）
    assertPasswordNotContainingUsername(newPassword, existing.username);
    await assertPasswordNotSameAsCurrent(newPassword, existing.passwordHash);
    const passwordHash = await bcrypt.hash(newPassword, 10);
    // 同步 bump tokenVersion：该用户全部存量 access/refresh token 立即失效（强制重登）；
    // 与撤销其全部托管 refreshToken 同一事务（中途失败不留中间态，与 remove 口径一致）
    await db.transaction(async (tx) => {
      await tx
        .update(users)
        .set({ passwordHash, tokenVersion: sql`${users.tokenVersion} + 1` })
        .where(eq(users.id, id));
      await tx.delete(refreshTokens).where(eq(refreshTokens.userId, id));
    });
    await this.writeLog('user.reset_password', operatorId, { id });
    return null;
  }

  async updateStatus(id: string, status: 'active' | 'disabled', operatorId: string | null) {
    const existing = await db.query.users.findFirst({
      where: and(eq(users.id, id), isNull(users.deletedAt)),
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'USER_NOT_FOUND',
        message: '用户不存在',
      });
    }
    // v1.4.6 保护：不能停用自己/受保护用户（启用自己允许，故仅在 disabled 时校验）
    if (status === 'disabled') {
      await this.assertTargetOperable(existing, operatorId);
    }
    // 封禁时 bump tokenVersion 并清空托管会话：已登录设备即刻全端下线；
    // 解封不 bump（恢复账号无需追加撤销）。
    await db.transaction(async (tx) => {
      const [updated] = await tx
        .update(users)
        .set({
          status,
          ...(status === 'disabled' ? { tokenVersion: sql`${users.tokenVersion} + 1` } : {}),
        })
        .where(eq(users.id, id))
        .returning();
      // 停用与清空托管会话同一事务（中途失败不留「已停用但会话存活」中间态）
      if (status === 'disabled') {
        await tx.delete(refreshTokens).where(eq(refreshTokens.userId, id));
      }
      return [updated];
    });
    await this.writeLog('user.status_update', operatorId, { id, status });
    // 同上：统一走读路径组装（GAP-REPORT §8.1）
    return this.findOne(id);
  }
}
