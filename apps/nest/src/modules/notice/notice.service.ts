import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  isNull,
  lte,
  sql,
} from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import { db } from '@/db/client';
import {
  notices,
  noticeScopes,
  noticeReadRecords,
  noticeRemindLogs,
  notifications,
  depts,
  posts,
  users,
  logs,
  userPosts,
} from '@/db/schema';
import {
  assertScopeTargets,
  buildDeptPathMap,
  collectDeptSubtreeIds,
  DbOrTx,
  normalizeEmploymentStatus,
  resolveScopeUserIds,
} from '@/modules/org/org-views';
import { AuthUser } from '@/auth/auth.service';
import { NoticeCreateDto } from './dto/notice.dto';
import { NoticeUpdateDto } from './dto/notice.dto';
import { NoticeQueryDto } from './dto/notice-query.dto';
import { NoticeMineQueryDto } from './dto/notice-query.dto';
import { NoticeReadStatsQueryDto } from './dto/notice-query.dto';

/** 管理侧/消费侧共用的公告视图（与 openapi.yaml Notice 对齐） */
export type NoticeView = {
  id: string;
  title: string;
  content?: string;
  publisherId: string | null;
  publisherName: string | null;
  /** 发布人邮箱（发布人被删除时为 null；列表/详情/我的公告均返回） */
  publisherEmail: string | null;
  /** 发布人头像（发布人被删除时为 null） */
  publisherAvatar: string | null;
  isTop: boolean;
  status: string;
  publishTime: Date;
  /** 范围明细（列表返回 targetName 回填；detail 详情亦返回） */
  scopes?: NoticeScopeView[];
  scopeCount?: number;
  readCount: number;
  totalCount: number;
  readRate: number | null;
  /** 当前用户的首次阅读时间（详情返回；管理视角或范围外查看为 null） */
  myReadAt?: string | null;
  /** 最近已读人员（管理列表回填；按已读时间倒序最多 3 个） */
  readers?: NoticeReaderView[];
  createdAt: Date;
  updatedAt: Date;
};

/** 已读人员摘要（窗口函数取最近 3 条；总数复用 readCount） */
export type NoticeReaderView = {
  id: string;
  name: string;
  avatar: string | null;
};

/** 范围明细（targetName 由调用方回填） */
export type NoticeScopeView = {
  scopeType: 'dept' | 'post' | 'user';
  targetId: string;
  targetName: string | null;
};

/** 详情查询行（findVisibleDetail / 写后管理视图共用） */
type NoticeDetailRow = {
  id: string;
  title: string;
  content: string;
  publisherId: string | null;
  publisherName: string | null;
  publisherEmail: string | null;
  publisherAvatar: string | null;
  isTop: boolean;
  status: string;
  publishTime: Date;
  createdAt: Date;
  updatedAt: Date;
};

const SORTABLE_COLUMNS: Record<string, PgColumn> = {
  title: notices.title,
  status: notices.status,
  publishTime: notices.publishTime,
  createdAt: notices.createdAt,
  updatedAt: notices.updatedAt,
};

/** 全量权限位（对外正数形态，super_admin 判定与守卫一致） */
const SUPER_ADMIN_POSITIVE = '9223372036854775807';

function isSuperAdmin(user: AuthUser): boolean {
  const bits = String(user.permissions);
  return bits === '-1' || bits === SUPER_ADMIN_POSITIVE;
}

/** 公告 HTML → 通知摘要纯文本（剥标签 + 解常见实体 + 折叠空白 + 截断） */
function summarizeNoticeContent(html: string, max = 140): string {
  const text = html
    // [^<>]* 而非 [^>]*：后者在仅含大量 '<' 的输入上会退化为二次复杂度
    .replace(/<[^<>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    // &amp; 必须最后解码：先解会让 &amp;lt; 被二次解码成 '<'
    .replace(/&amp;/gi, '&')
    .replace(/\s+/g, ' ')
    .trim();
  return text.length > max ? `${text.slice(0, max)}…` : text;
}

@Injectable()
export class NoticesService {
  private async writeLog(
    action: string,
    operatorId: string | null,
    detail?: unknown,
  ) {
    try {
      await db.insert(logs).values({
        type: 'operation',
        action,
        userId: operatorId,
        detail: detail === undefined ? null : detail,
      });
    } catch (err) {
      console.error('[notices] 写入日志失败:', err);
    }
  }

  /** 编辑/删除/撤回/催办保护：发布人本人或 super_admin（PRD 7.3） */
  private assertNoticeOperator(notice: { publisherId: string | null }, user: AuthUser) {
    if (notice.publisherId === user.id || isSuperAdmin(user)) return;
    throw new ForbiddenException({
      code: 'NOTICE_NOT_PUBLISHER',
      message: '仅发布人本人或超级管理员可操作该公告',
    });
  }

  /** 校验发布范围目标存在性（无效 → 400 VALIDATION_ERROR） */
  private assertScopeTargets(scopes: { scopeType: string; targetId: string }[]) {
    return assertScopeTargets(scopes);
  }

  /**
   * 范围内总人数（去重，含离职——已读率分母口径）与已读人数。
   * 范围解析为动态 CTE（范围记录不按人展开），当页逐条并行统计。
   */
  private async computeStats(noticeId: string): Promise<{
    readCount: number;
    totalCount: number;
    readRate: number | null;
  }> {
    const scopeRows = await db
      .select()
      .from(noticeScopes)
      .where(eq(noticeScopes.noticeId, noticeId));
    const scopeInputs = scopeRows.map((r) => ({
      scopeType: r.scopeType as 'dept' | 'post' | 'user',
      targetId: r.targetId,
    }));
    const userIds = await resolveScopeUserIds(scopeInputs);
    const totalCount = userIds.length;
    if (totalCount === 0) {
      return { readCount: 0, totalCount: 0, readRate: null };
    }
    const [readRow] = await db
      .select({ total: count() })
      .from(noticeReadRecords)
      .where(
        and(
          eq(noticeReadRecords.noticeId, noticeId),
          inArray(noticeReadRecords.userId, userIds),
        ),
      );
    const readCount = Number(readRow.total);
    return {
      readCount,
      totalCount,
      readRate: Math.round((readCount / totalCount) * 10000) / 100,
    };
  }
  /** 管理列表统计视图（批量版返回结构，口径与逐条 computeStats 完全一致） */
  private async computeStatsBatch(
    noticeIds: string[],
  ): Promise<
    Map<string, { readCount: number; totalCount: number; readRate: number | null }>
  > {
    type Stats = { readCount: number; totalCount: number; readRate: number | null };
    const map = new Map<string, Stats>();
    for (const id of noticeIds) {
      map.set(id, { readCount: 0, totalCount: 0, readRate: null });
    }
    if (noticeIds.length === 0) return map;

    // 1. 全页 scope 行一次取出并按公告分组，同时合并三粒度目标（跨公告去重）
    const scopeRows = await db
      .select()
      .from(noticeScopes)
      .where(inArray(noticeScopes.noticeId, noticeIds));
    const scopesByNotice = new Map<
      string,
      { scopeType: 'dept' | 'post' | 'user'; targetId: string }[]
    >();
    for (const id of noticeIds) scopesByNotice.set(id, []);
    const allDeptIds = new Set<string>();
    const allPostIds = new Set<string>();
    const allUserIds = new Set<string>();
    for (const r of scopeRows) {
      scopesByNotice.get(r.noticeId)?.push({
        scopeType: r.scopeType as 'dept' | 'post' | 'user',
        targetId: r.targetId,
      });
      if (r.scopeType === 'dept') allDeptIds.add(r.targetId);
      else if (r.scopeType === 'post') allPostIds.add(r.targetId);
      else allUserIds.add(r.targetId);
    }

    // 2. 部门子树：每个**不同**部门目标一次递归 CTE（页内共享目标自然去重）
    const subtreeByDept = new Map<string, string[]>();
    for (const deptId of allDeptIds) {
      subtreeByDept.set(deptId, await collectDeptSubtreeIds(deptId));
    }

    // 3. 范围解析三段合并（各 1 次查询，替代每公告 3 次）：
    //    dept 过滤 users（子树并集）、post join users、直接目标 users
    const usersByDept = new Map<string, Set<string>>();
    const allSubtreeIds = new Set<string>();
    for (const ids of subtreeByDept.values()) {
      for (const id of ids) allSubtreeIds.add(id);
    }
    if (allSubtreeIds.size > 0) {
      const rows = await db
        .select({ id: users.id, deptId: users.deptId })
        .from(users)
        .where(
          and(isNull(users.deletedAt), inArray(users.deptId, [...allSubtreeIds])),
        );
      for (const r of rows) {
        if (!r.deptId) continue;
        let set = usersByDept.get(r.deptId);
        if (!set) {
          set = new Set<string>();
          usersByDept.set(r.deptId, set);
        }
        set.add(r.id);
      }
    }

    const usersByPost = new Map<string, Set<string>>();
    if (allPostIds.size > 0) {
      const rows = await db
        .select({ userId: userPosts.userId, postId: userPosts.postId })
        .from(userPosts)
        .innerJoin(
          users,
          and(eq(userPosts.userId, users.id), isNull(users.deletedAt)),
        )
        .where(inArray(userPosts.postId, [...allPostIds]));
      for (const r of rows) {
        let set = usersByPost.get(r.postId);
        if (!set) {
          set = new Set<string>();
          usersByPost.set(r.postId, set);
        }
        set.add(r.userId);
      }
    }

    const validDirectUsers = new Set<string>();
    if (allUserIds.size > 0) {
      const rows = await db
        .select({ id: users.id })
        .from(users)
        .where(and(isNull(users.deletedAt), inArray(users.id, [...allUserIds])));
      for (const r of rows) validDirectUsers.add(r.id);
    }

    // 4. 内存组装每公告范围用户集合（口径同逐条版：三类并集、含离职），
    //    同时求全页并集供已读明细查询圈定
    const scopeUsersByNotice = new Map<string, Set<string>>();
    const unionUsers = new Set<string>();
    for (const id of noticeIds) {
      const users0 = new Set<string>();
      for (const s of scopesByNotice.get(id) ?? []) {
        if (s.scopeType === 'dept') {
          for (const deptId of subtreeByDept.get(s.targetId) ?? []) {
            for (const u of usersByDept.get(deptId) ?? []) users0.add(u);
          }
        } else if (s.scopeType === 'post') {
          for (const u of usersByPost.get(s.targetId) ?? []) users0.add(u);
        } else if (validDirectUsers.has(s.targetId)) {
          users0.add(s.targetId);
        }
      }
      scopeUsersByNotice.set(id, users0);
      for (const u of users0) unionUsers.add(u);
    }

    // 5. 已读明细一次取出（限定全页范围用户并集），内存按公告求交集计数——
    //    与逐条版 WHERE notice_id = ? AND user_id IN (该公告范围) 完全同口径
    if (unionUsers.size > 0) {
      const readRows = await db
        .select({
          noticeId: noticeReadRecords.noticeId,
          userId: noticeReadRecords.userId,
        })
        .from(noticeReadRecords)
        .where(
          and(
            inArray(noticeReadRecords.noticeId, noticeIds),
            inArray(noticeReadRecords.userId, [...unionUsers]),
          ),
        );
      for (const r of readRows) {
        const scope = scopeUsersByNotice.get(r.noticeId);
        const stats = map.get(r.noticeId);
        if (scope && stats && scope.has(r.userId)) stats.readCount += 1;
      }
    }

    // 6. 分母与已读率（readRate = 百分比两位小数，与逐条版一致）
    for (const [id, stats] of map) {
      const total = scopeUsersByNotice.get(id)?.size ?? 0;
      stats.totalCount = total;
      stats.readRate =
        total === 0 ? null : Math.round((stats.readCount / total) * 10000) / 100;
    }
    return map;
  }

  /** 范围明细（targetName 回填） */
  private async loadScopes(noticeId: string): Promise<NoticeScopeView[]> {
    const rows = await db
      .select()
      .from(noticeScopes)
      .where(eq(noticeScopes.noticeId, noticeId))
      .orderBy(asc(noticeScopes.createdAt));

    const deptIds = rows.filter((r) => r.scopeType === 'dept').map((r) => r.targetId);
    const postIds = rows.filter((r) => r.scopeType === 'post').map((r) => r.targetId);
    const userIds = rows.filter((r) => r.scopeType === 'user').map((r) => r.targetId);

    const [deptRows, postRows, userRows] = await Promise.all([
      deptIds.length
        ? db.select({ id: depts.id, name: depts.name }).from(depts).where(inArray(depts.id, deptIds))
        : Promise.resolve([]),
      postIds.length
        ? db.select({ id: posts.id, name: posts.name }).from(posts).where(inArray(posts.id, postIds))
        : Promise.resolve([]),
      userIds.length
        ? db
            .select({ id: users.id, name: users.displayName })
            .from(users)
            .where(inArray(users.id, userIds))
        : Promise.resolve([]),
    ]);
    const deptMap = new Map(deptRows.map((r) => [r.id, r.name]));
    const postMap = new Map(postRows.map((r) => [r.id, r.name]));
    const userMap = new Map(userRows.map((r) => [r.id, r.name]));

    return rows.map((r) => ({
      scopeType: r.scopeType as NoticeScopeView['scopeType'],
      targetId: r.targetId,
      targetName:
        deptMap.get(r.targetId) ?? postMap.get(r.targetId) ?? userMap.get(r.targetId) ?? null,
    }));
  }

  /**
   * 给范围内全员写站内信（新公告发布）：title 直接用公告标题，content 存纯文本摘要。
   * client：库客户端或调用方事务——create 时须传事务，通知写入与公告/范围写入
   * 原子化（通知写失败整体回滚）；且范围行由该事务写入，解析读取必须同源，
   * 否则读不到未提交的范围行。
   */
  async notifyScopePublish(
    client: DbOrTx,
    noticeId: string,
    title: string,
    content: string | null,
  ) {
    const summary = content ? summarizeNoticeContent(content) : null;
    const scopeRows = await client
      .select()
      .from(noticeScopes)
      .where(eq(noticeScopes.noticeId, noticeId));
    const userIds = await resolveScopeUserIds(
      scopeRows.map((r) => ({
        scopeType: r.scopeType as 'dept' | 'post' | 'user',
        targetId: r.targetId,
      })),
      client,
    );
    if (userIds.length === 0) return 0;

    // 分批写入（每批 1000），避免单条 INSERT 过大；批必须落在同一事务内，不能拆出
    const BATCH = 1000;
    for (let i = 0; i < userIds.length; i += BATCH) {
      const batch = userIds.slice(i, i + BATCH);
      await client.insert(notifications).values(
        batch.map((recipientId) => ({
          recipientId,
          type: 'notice_publish',
          title,
          content: summary,
          link: `/org/notices/${noticeId}`,
        })),
      );
    }
    return userIds.length;
  }

  /** 管理列表（分页 + keyword + status；当页并行统计已读率） */
  async findAll(query: NoticeQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;

    const conditions = [isNull(notices.deletedAt)];
    const normalizedKeyword = query.keyword?.trim();

    if (normalizedKeyword) {
      const pattern = `%${normalizedKeyword}%`;
      conditions.push(sql`${notices.title} ILIKE ${pattern}`);
    }
    if (query.status) {
      conditions.push(eq(notices.status, query.status));
    }
    const where = and(...conditions);

    const [{ total }] = await db
      .select({ total: count() })
      .from(notices)
      .where(where);

    const sortCol =
      query.sort && SORTABLE_COLUMNS[query.sort] ? query.sort : 'createdAt';
    const dir = query.order === 'asc' ? asc : desc;

    // 置顶在前、其次按排序列；次级 createdAt 降序 + id 兜底，主列即 createdAt 时不重复加
    const rows = await db
      .select({
        id: notices.id,
        title: notices.title,
        publisherId: notices.publisherId,
        publisherName: users.displayName,
        publisherEmail: users.email,
        publisherAvatar: users.avatar,
        isTop: notices.isTop,
        status: notices.status,
        publishTime: notices.publishTime,
        createdAt: notices.createdAt,
        updatedAt: notices.updatedAt,
      })
      .from(notices)
      .leftJoin(users, eq(notices.publisherId, users.id))
      .where(where)
      .orderBy(
        desc(notices.isTop),
        dir(SORTABLE_COLUMNS[sortCol]),
        ...(sortCol === 'createdAt' ? [] : [desc(notices.createdAt)]),
        desc(notices.id),
      )
      .limit(pageSize)
      .offset((page - 1) * pageSize);

    // 范围明细批量装载（一次 IN 全页 scope 行 + 3 组批量名称回填），
    // 替代「每行 loadScopes」——避免 N 行 × 4 组查询同时打满连接池
    const noticeIds = rows.map((r) => r.id);
    const scopesByNotice = await this.loadScopesBatch(noticeIds);
    const readersByNotice = await this.loadReadersBatch(noticeIds);

    // 已读统计整页一次批量（口径与逐条 computeStats 完全一致），
    // 查询数从「行数 × 5-6」降为「页内不同部门目标数 + 4」，内存组装修复视图
    const statsByNotice = await this.computeStatsBatch(noticeIds);
    const statsList = rows.map((row) => {
      const scopes = scopesByNotice.get(row.id) ?? [];
      const stats =
        statsByNotice.get(row.id) ?? { readCount: 0, totalCount: 0, readRate: null };
      return {
        ...row,
        content: undefined,
        scopes,
        scopeCount: scopes.length,
        readers: readersByNotice.get(row.id) ?? [],
        readCount: stats.readCount,
        totalCount: stats.totalCount,
        readRate: stats.readRate,
      } as NoticeView;
    });

    return {
      data: statsList,
      pagination: { page, pageSize, total },
    };
  }

  /** 批量装载多条公告的最近已读人员（窗口函数每组取 3 条）：全页 1 组查询 */
  private async loadReadersBatch(
    noticeIds: string[],
  ): Promise<Map<string, NoticeReaderView[]>> {
    const map = new Map<string, NoticeReaderView[]>();
    if (noticeIds.length === 0) return map;
    for (const id of noticeIds) map.set(id, []);

    const result = await db.execute(sql`
      SELECT t.notice_id, t.user_id, t.display_name, t.avatar
      FROM (
        SELECT rr.notice_id, rr.user_id, u.display_name, u.avatar,
               row_number() OVER (
                 PARTITION BY rr.notice_id
                 ORDER BY rr.read_at DESC, rr.user_id
               ) AS rn
        FROM notice_read_records rr
        INNER JOIN users u ON u.id = rr.user_id
        WHERE rr.notice_id IN (${sql.join(noticeIds.map((id) => sql`${id}`), sql`, `)})
      ) t
      WHERE t.rn <= 3
    `);
    const rows = result.rows as {
      notice_id: string;
      user_id: string;
      display_name: string;
      avatar: string | null;
    }[];

    for (const row of rows) {
      map.get(row.notice_id)?.push({
        id: row.user_id,
        name: row.display_name,
        avatar: row.avatar,
      });
    }
    return map;
  }

  /** 批量装载多条公告的范围明细（含 targetName 回填）：全页 4 组查询 */
  private async loadScopesBatch(noticeIds: string[]): Promise<Map<string, NoticeScopeView[]>> {
    const map = new Map<string, NoticeScopeView[]>();
    if (noticeIds.length === 0) return map;
    for (const id of noticeIds) map.set(id, []);

    const rows = await db
      .select()
      .from(noticeScopes)
      .where(inArray(noticeScopes.noticeId, noticeIds))
      .orderBy(asc(noticeScopes.createdAt));

    const deptIds = rows.filter((r) => r.scopeType === 'dept').map((r) => r.targetId);
    const postIds = rows.filter((r) => r.scopeType === 'post').map((r) => r.targetId);
    const userIds = rows.filter((r) => r.scopeType === 'user').map((r) => r.targetId);

    const [deptRows, postRows, userRows] = await Promise.all([
      deptIds.length
        ? db.select({ id: depts.id, name: depts.name }).from(depts).where(inArray(depts.id, deptIds))
        : Promise.resolve([]),
      postIds.length
        ? db.select({ id: posts.id, name: posts.name }).from(posts).where(inArray(posts.id, postIds))
        : Promise.resolve([]),
      userIds.length
        ? db
            .select({ id: users.id, name: users.displayName })
            .from(users)
            .where(inArray(users.id, userIds))
        : Promise.resolve([]),
    ]);
    const deptMap = new Map(deptRows.map((r) => [r.id, r.name]));
    const postMap = new Map(postRows.map((r) => [r.id, r.name]));
    const userMap = new Map(userRows.map((r) => [r.id, r.name]));

    for (const r of rows) {
      map.get(r.noticeId)?.push({
        scopeType: r.scopeType as NoticeScopeView['scopeType'],
        targetId: r.targetId,
        targetName:
          deptMap.get(r.targetId) ?? postMap.get(r.targetId) ?? userMap.get(r.targetId) ?? null,
      });
    }
    return map;
  }

  /** 我的公告（全员消费端）：范围内已发布，置顶在前、发布时间降序 */
  async findMine(userId: string, query: NoticeMineQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;
    const keyword = query.keyword?.trim() ?? '';
    const readStatus = query.readStatus ?? 'all';
    const keywordPattern = keyword ? `%${keyword}%` : null;
    const readFilterSql =
      readStatus === 'read'
        ? sql`rr.read_at IS NOT NULL`
        : readStatus === 'unread'
          ? sql`rr.read_at IS NULL`
          : sql`TRUE`;
    const keywordFilterSql = keywordPattern
      ? sql`n.title ILIKE ${keywordPattern}`
      : sql`TRUE`;

    // 可见公告集合：三段 UNION（user 直接 / post 经 user_posts / dept 祖先链含自身）
    // 部门方向：公告挂在上级部门时，下级部门成员也可见，故按用户部门的祖先链匹配，
    // 而不是按当前部门向下展开子树（后者会让上级部门发布的公告对子部门成员不可见）。
    const visible = await db.execute(sql`
      SELECT DISTINCT n.id, n.is_top, n.publish_time
      FROM notices n
      LEFT JOIN notice_read_records rr
        ON rr.notice_id = n.id AND rr.user_id = ${userId}
      WHERE n.deleted_at IS NULL AND n.status = 'published'
        AND ${keywordFilterSql}
        AND ${readFilterSql}
        AND n.id IN (
          SELECT notice_id FROM notice_scopes WHERE scope_type = 'user' AND target_id = ${userId}
          UNION
          SELECT notice_id FROM notice_scopes
          WHERE scope_type = 'post'
            AND target_id IN (SELECT post_id FROM user_posts WHERE user_id = ${userId})
          UNION
          SELECT notice_id FROM notice_scopes
          WHERE scope_type = 'dept'
            AND target_id IN (
              WITH RECURSIVE dept_tree AS (
                SELECT id, parent_id FROM depts
                WHERE id = (SELECT dept_id FROM users WHERE id = ${userId})
                  AND deleted_at IS NULL
                UNION ALL
                SELECT d.id, d.parent_id FROM depts d
                  INNER JOIN dept_tree dt ON d.id = dt.parent_id
                WHERE d.deleted_at IS NULL
              )
              SELECT id FROM dept_tree
            )
        )
      ORDER BY n.is_top DESC, n.publish_time DESC
      LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}
    `);
    const visibleRows = visible.rows as {
      id: string;
      is_top: boolean;
      publish_time: Date;
    }[];

    const totalResult = await db.execute(sql`
      SELECT COUNT(DISTINCT n.id)::int AS total
      FROM notices n
      LEFT JOIN notice_read_records rr
        ON rr.notice_id = n.id AND rr.user_id = ${userId}
      WHERE n.deleted_at IS NULL AND n.status = 'published'
        AND ${keywordFilterSql}
        AND ${readFilterSql}
        AND n.id IN (
          SELECT notice_id FROM notice_scopes WHERE scope_type = 'user' AND target_id = ${userId}
          UNION
          SELECT notice_id FROM notice_scopes
          WHERE scope_type = 'post'
            AND target_id IN (SELECT post_id FROM user_posts WHERE user_id = ${userId})
          UNION
          SELECT notice_id FROM notice_scopes
          WHERE scope_type = 'dept'
            AND target_id IN (
              WITH RECURSIVE dept_tree AS (
                SELECT id, parent_id FROM depts
                WHERE id = (SELECT dept_id FROM users WHERE id = ${userId})
                  AND deleted_at IS NULL
                UNION ALL
                SELECT d.id, d.parent_id FROM depts d
                  INNER JOIN dept_tree dt ON d.id = dt.parent_id
                WHERE d.deleted_at IS NULL
              )
              SELECT id FROM dept_tree
            )
        )
    `);
    const total = Number(
      (totalResult.rows as { total?: number | string }[])[0]?.total ?? 0,
    );

    const ids = visibleRows.map((r) => r.id);
    const rows = ids.length
      ? await db
          .select({
            id: notices.id,
            title: notices.title,
            publisherId: notices.publisherId,
            publisherName: users.displayName,
            publisherEmail: users.email,
            publisherAvatar: users.avatar,
            isTop: notices.isTop,
            status: notices.status,
            publishTime: notices.publishTime,
            myReadAt: noticeReadRecords.readAt,
            createdAt: notices.createdAt,
            updatedAt: notices.updatedAt,
          })
          .from(notices)
          .leftJoin(users, eq(notices.publisherId, users.id))
          .leftJoin(
            noticeReadRecords,
            and(
              eq(notices.id, noticeReadRecords.noticeId),
              eq(noticeReadRecords.userId, userId),
            ),
          )
          .where(inArray(notices.id, ids))
          .orderBy(desc(notices.isTop), desc(notices.publishTime), desc(notices.id))
      : [];

    return {
      data: rows.map((row) => ({
        ...row,
        readCount: 0,
        totalCount: 0,
        readRate: null,
        myReadAt: row.myReadAt?.toISOString() ?? null,
      })) as NoticeView[],
      pagination: { page, pageSize, total },
    };
  }

  /** 详情（可见性校验 + 范围内自动记首读；ip 由 controller 从请求取） */
  async findVisibleDetail(
    id: string,
    user: AuthUser,
    ipAddress = '',
  ): Promise<NoticeView & { scopes: NoticeScopeView[] }> {
    const row = await this.loadDetailRow(id);

    // 管理可见 = super_admin 或拥有 SEARCH 位（位掩码 1n）
    const hasSearch =
      isSuperAdmin(user) ||
      (BigInt(user.permissions) & 1n) !== 0n;

    // 状态拦截：非管理视角仅可查看已发布公告——
    // draft（定时未发布）随创建即写发布范围，withdrawn 已收回内容，
    // 二者对范围 / 站内信凭证用户都必须拦在全文之前（撤回语义不被穿透）。
    if (!hasSearch && row.status !== 'published') {
      throw new ForbiddenException({
        code: 'NOTICE_NOT_VISIBLE',
        message: '您不在该公告的发布范围内',
      });
    }

    // 管理可见（SEARCH 位或超管）或范围内用户
    const scopeRows = await db
      .select()
      .from(noticeScopes)
      .where(eq(noticeScopes.noticeId, id));
    const scopeInputs = scopeRows.map((r) => ({
      scopeType: r.scopeType as 'dept' | 'post' | 'user',
      targetId: r.targetId,
    }));
    const scopedUserIds = await resolveScopeUserIds(scopeInputs);
    const inScope = scopedUserIds.includes(user.id);

    // 通知消费凭证：发布时收到过该公告的站内信 = 当时在发布范围内，
    // 此后即使被移出范围（调岗 / 组织调整），凭站内信记录仍可查看详情
    // （「能在通知列表看到，就能查看详情」的消费语义）。
    let hasNotification = false;
    if (!hasSearch && !inScope) {
      const [notifyRow] = await db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.recipientId, user.id),
            eq(notifications.link, `/org/notices/${id}`),
          ),
        )
        .limit(1);
      hasNotification = !!notifyRow;
    }

    if (!hasSearch && !inScope && !hasNotification) {
      throw new ForbiddenException({
        code: 'NOTICE_NOT_VISIBLE',
        message: '您不在该公告的发布范围内',
      });
    }

    // 范围内用户进详情即记首读（唯一约束幂等，仅记首次）
    if (inScope && row.status === 'published') {
      await db
        .insert(noticeReadRecords)
        .values({
          noticeId: id,
          userId: user.id,
          ipAddress,
        })
        .onConflictDoNothing();
    }

    return this.buildDetailView(row, user.id);
  }

  /** 详情行（未删除）；不存在抛 404。可见性判定由调用方负责。 */
  private async loadDetailRow(id: string): Promise<NoticeDetailRow> {
    const [row] = await db
      .select({
        id: notices.id,
        title: notices.title,
        content: notices.content,
        publisherId: notices.publisherId,
        publisherName: users.displayName,
        publisherEmail: users.email,
        publisherAvatar: users.avatar,
        isTop: notices.isTop,
        status: notices.status,
        publishTime: notices.publishTime,
        createdAt: notices.createdAt,
        updatedAt: notices.updatedAt,
      })
      .from(notices)
      .leftJoin(users, eq(notices.publisherId, users.id))
      .where(and(eq(notices.id, id), isNull(notices.deletedAt)));
    if (!row) {
      throw new NotFoundException({
        code: 'NOTICE_NOT_FOUND',
        message: '公告不存在',
      });
    }
    return row;
  }

  /**
   * 组装详情视图（scopes / stats / 当前用户首读时间）。
   *
   * 不做任何可见性判定，也不写入阅读记录——GET 详情与写操作后的管理视图
   * 共用本方法，差异只在前置闸门与是否记首读。
   */
  private async buildDetailView(
    row: NoticeDetailRow,
    userId: string | null,
  ): Promise<NoticeView & { scopes: NoticeScopeView[] }> {
    const scopes = await this.loadScopes(row.id);
    const stats = await this.computeStats(row.id);

    // 当前用户的首次阅读时间（记首读之后查询，本次触发阅读也返回）；
    // 管理视角（SEARCH 位 / 超管）或范围外查看不产生阅读记录，为 null
    let myReadAt: Date | null = null;
    if (userId) {
      const [myRead] = await db
        .select({ readAt: noticeReadRecords.readAt })
        .from(noticeReadRecords)
        .where(
          and(
            eq(noticeReadRecords.noticeId, row.id),
            eq(noticeReadRecords.userId, userId),
          ),
        )
        .limit(1);
      myReadAt = myRead?.readAt ?? null;
    }

    return {
      ...row,
      scopes,
      scopeCount: scopes.length,
      readCount: stats.readCount,
      totalCount: stats.totalCount,
      readRate: stats.readRate,
      myReadAt: myReadAt?.toISOString() ?? null,
    };
  }

  /**
   * 写操作后的管理视图：复用详情组装，但**不经过** findVisibleDetail 的可见性闸门。
   *
   * 修复「只有 EDIT 没有 SEARCH」的角色编辑草稿 / 撤回后公告时：写事务已提交，
   * 返回视图却因可见性闸门 403，客户端误判失败。本视图不写阅读记录，GET 详情
   * 的可见性语义保持不变。
   */
  private async findManagerDetail(
    id: string,
    userId: string,
  ): Promise<NoticeView & { scopes: NoticeScopeView[] }> {
    const row = await this.loadDetailRow(id);
    return this.buildDetailView(row, userId);
  }

  /** 创建公告（立即发布或定时草稿） */
  async create(dto: NoticeCreateDto, user: AuthUser) {
    await this.assertScopeTargets(dto.scopeTargets);

    const publishTime = dto.publishTime ? new Date(dto.publishTime) : new Date();
    const isScheduled = publishTime.getTime() > Date.now();
    const status = isScheduled ? 'draft' : 'published';

    const created = await db.transaction(async (tx) => {
      const [row] = await tx
        .insert(notices)
        .values({
          title: dto.title,
          content: dto.content,
          publisherId: user.id,
          isTop: dto.isTop ?? false,
          status,
          publishTime,
        })
        .returning();

      await tx.insert(noticeScopes).values(
        dto.scopeTargets.map((s) => ({
          noticeId: row.id,
          scopeType: s.scopeType,
          targetId: s.targetId,
        })),
      );

      // 立即发布：范围内全员站内信与公告/范围写入同一事务——
      // 通知写失败整体回滚，避免「公告已发布但无人收到」中间态；
      // 范围行由本事务写入，解析读取必须走同一 tx（分批保持在事务内不拆出）
      if (status === 'published') {
        await this.notifyScopePublish(
          tx,
          row.id,
          row.title,
          row.content ?? null,
        );
      }
      return row;
    });

    await this.writeLog('notice.create', user.id, {
      id: created.id,
      title: created.title,
      status,
    });

    const scopes = await this.loadScopes(created.id);
    const stats = await this.computeStats(created.id);
    return {
      ...created,
      publisherName: user.displayName,
      publisherEmail: user.email,
      publisherAvatar: user.avatar,
      scopes,
      scopeCount: scopes.length,
      ...stats,
    };
  }

  /** 编辑公告（draft/published 可编辑） */
  async update(id: string, dto: NoticeUpdateDto, user: AuthUser) {
    const existing = await db.query.notices.findFirst({
      where: and(eq(notices.id, id), isNull(notices.deletedAt)),
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'NOTICE_NOT_FOUND',
        message: '公告不存在',
      });
    }
    this.assertNoticeOperator(existing, user);
    if (existing.status === 'withdrawn') {
      throw new ConflictException({
        code: 'NOTICE_NOT_PUBLISHED',
        message: '已撤回的公告不可编辑',
      });
    }

    if (dto.scopeTargets !== undefined) {
      await this.assertScopeTargets(dto.scopeTargets);
    }

    await db.transaction(async (tx) => {
      await tx
        .update(notices)
        .set({
          title: dto.title ?? existing.title,
          content: dto.content ?? existing.content,
          isTop: dto.isTop ?? existing.isTop,
          publishTime: dto.publishTime ? new Date(dto.publishTime) : existing.publishTime,
        })
        .where(eq(notices.id, id));

      if (dto.scopeTargets !== undefined) {
        // 全量替换范围
        await tx.delete(noticeScopes).where(eq(noticeScopes.noticeId, id));
        await tx.insert(noticeScopes).values(
          dto.scopeTargets.map((s) => ({
            noticeId: id,
            scopeType: s.scopeType,
            targetId: s.targetId,
          })),
        );
      }
    });

    await this.writeLog('notice.update', user.id, { id });
    // 写后返回管理视图：事务已提交，不能因「只有 EDIT 没有 SEARCH」的可见性闸门
    // 再抛 403（否则数据已改、客户端看到失败）
    return this.findManagerDetail(id, user.id);
  }

  /** 删除公告（软删；同步清理范围/阅读/催办记录） */
  async remove(id: string, user: AuthUser) {
    const existing = await db.query.notices.findFirst({
      where: and(eq(notices.id, id), isNull(notices.deletedAt)),
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'NOTICE_NOT_FOUND',
        message: '公告不存在',
      });
    }
    this.assertNoticeOperator(existing, user);

    await db.transaction(async (tx) => {
      await tx
        .update(notices)
        .set({ deletedAt: new Date() })
        .where(eq(notices.id, id));
      // 关联明细随主记录软删一并清理（阅读记录属审计数据，保留）
      await tx.delete(noticeScopes).where(eq(noticeScopes.noticeId, id));
      await tx.delete(noticeRemindLogs).where(eq(noticeRemindLogs.noticeId, id));
      // 关联站内信同步清理：公告已删，指向它的「新公告」通知失效，
      // 保留会让铃铛列表出现点开即 404 的死通知
      await tx
        .delete(notifications)
        .where(eq(notifications.link, `/org/notices/${id}`));
    });
    await this.writeLog('notice.delete', user.id, { id, title: existing.title });
    return null;
  }

  /** 撤回公告（published → withdrawn） */
  async withdraw(id: string, user: AuthUser) {
    const existing = await db.query.notices.findFirst({
      where: and(eq(notices.id, id), isNull(notices.deletedAt)),
    });
    if (!existing) {
      throw new NotFoundException({
        code: 'NOTICE_NOT_FOUND',
        message: '公告不存在',
      });
    }
    this.assertNoticeOperator(existing, user);
    if (existing.status !== 'published') {
      throw new ConflictException({
        code: 'NOTICE_NOT_PUBLISHED',
        message: '仅已发布的公告可撤回',
      });
    }

    await db.transaction(async (tx) => {
      await tx
        .update(notices)
        .set({ status: 'withdrawn' })
        .where(eq(notices.id, id));
      await tx
        .delete(notifications)
        .where(eq(notifications.link, `/org/notices/${id}`));
    });
    await this.writeLog('notice.withdraw', user.id, { id, title: existing.title });
    // 同上：已撤回公告对无 SEARCH 位的操作者不可见，但写操作本身必须回 200
    return this.findManagerDetail(id, user.id);
  }

  /** 已读/未读名单（分页） */
  async findReadStats(id: string, query: NoticeReadStatsQueryDto) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 10;

    const notice = await db.query.notices.findFirst({
      where: and(eq(notices.id, id), isNull(notices.deletedAt)),
    });
    if (!notice) {
      throw new NotFoundException({
        code: 'NOTICE_NOT_FOUND',
        message: '公告不存在',
      });
    }

    const scopeRows = await db
      .select()
      .from(noticeScopes)
      .where(eq(noticeScopes.noticeId, id));
    const scopeInputs = scopeRows.map((r) => ({
      scopeType: r.scopeType as 'dept' | 'post' | 'user',
      targetId: r.targetId,
    }));
    const scopeUserIds = await resolveScopeUserIds(scopeInputs);
    if (scopeUserIds.length === 0) {
      return {
        data: [],
        pagination: { page, pageSize, total: 0 },
      };
    }

    const extras = await this.loadReadStatEntries(id, scopeUserIds, query.status);
    const total = extras.length;
    const pageEntries = extras.slice((page - 1) * pageSize, page * pageSize);

    return {
      data: pageEntries,
      pagination: { page, pageSize, total },
    };
  }

  /** 装载已读/未读名单（含组织路径与主岗摘要；未读仅在职，已读含离职） */
  private async loadReadStatEntries(
    noticeId: string,
    scopeUserIds: string[],
    status: 'read' | 'unread',
  ) {
    const readRows = await db
      .select({
        userId: noticeReadRecords.userId,
        readAt: noticeReadRecords.readAt,
      })
      .from(noticeReadRecords)
      .where(eq(noticeReadRecords.noticeId, noticeId));
    const readMap = new Map(readRows.map((r) => [r.userId, r.readAt]));

    const userRows = await db
      .select({
        id: users.id,
        username: users.username,
        displayName: users.displayName,
        avatar: users.avatar,
        employmentStatus: users.employmentStatus,
        deptId: users.deptId,
      })
      .from(users)
      .where(inArray(users.id, scopeUserIds));

    // 主岗名映射
    const mainPostRows = await db
      .select({ userId: userPosts.userId, postName: posts.name })
      .from(userPosts)
      .innerJoin(posts, and(eq(userPosts.postId, posts.id), isNull(posts.deletedAt)))
      .where(and(inArray(userPosts.userId, scopeUserIds), eq(userPosts.isMain, true)));
    const mainPostMap = new Map(mainPostRows.map((r) => [r.userId, r.postName]));

    const deptPathMap = await buildDeptPathMap();

    const entries = [];
    for (const row of userRows) {
      const readAt = readMap.get(row.id) ?? null;
      const isRead = readAt !== null;
      if (status === 'read' && !isRead) continue;
      if (status === 'unread' && isRead) continue;
      // 未读名单不含离职（催办口径）；已读名单含离职（历史保留）
      if (
        status === 'unread' &&
        row.employmentStatus === 'resigned'
      ) {
        continue;
      }
      entries.push({
        userId: row.id,
        displayName: row.displayName,
        username: row.username,
        avatar: row.avatar,
        deptPath: row.deptId ? (deptPathMap.get(row.deptId) ?? null) : null,
        mainPostName: mainPostMap.get(row.id) ?? null,
        employmentStatus: normalizeEmploymentStatus(row.employmentStatus),
        readAt,
      });
    }
    // 排序：已读按时间降序；未读按姓名
    entries.sort((a, b) =>
      status === 'read'
        ? (b.readAt?.getTime() ?? 0) - (a.readAt?.getTime() ?? 0)
        : a.displayName.localeCompare(b.displayName, 'zh-CN'),
    );
    return entries;
  }

  /** 一键催办：给未读（在职）人员写站内信；24h 防频 */
  async remind(id: string, user: AuthUser) {
    const notice = await db.query.notices.findFirst({
      where: and(eq(notices.id, id), isNull(notices.deletedAt)),
    });
    if (!notice) {
      throw new NotFoundException({
        code: 'NOTICE_NOT_FOUND',
        message: '公告不存在',
      });
    }
    this.assertNoticeOperator(notice, user);
    if (notice.status !== 'published') {
      throw new ConflictException({
        code: 'NOTICE_NOT_PUBLISHED',
        message: '仅已发布的公告可催办',
      });
    }

    // 24h 防频
    const [recent] = await db
      .select({ total: count() })
      .from(noticeRemindLogs)
      .where(
        and(
          eq(noticeRemindLogs.noticeId, id),
          sql`${noticeRemindLogs.remindedAt} > now() - interval '24 hours'`,
        ),
      );
    if (Number(recent.total) > 0) {
      throw new ConflictException({
        code: 'NOTICE_REMIND_TOO_FREQUENT',
        message: '24 小时内已催办过，请稍后再试',
      });
    }

    const stats = await this.loadReadStatEntries(id, await this.resolveScopeIds(id), 'unread');
    const unreadUserIds = stats.map((s) => s.userId);
    if (unreadUserIds.length === 0) {
      throw new ConflictException({
        code: 'NOTICE_NO_UNREAD',
        message: '没有需要催办的未读人员',
      });
    }

    await db.transaction(async (tx) => {
      const BATCH = 1000;
      for (let i = 0; i < unreadUserIds.length; i += BATCH) {
        const batch = unreadUserIds.slice(i, i + BATCH);
        await tx.insert(notifications).values(
          batch.map((recipientId) => ({
            recipientId,
            type: 'notice_remind',
            title: `您有一条未读公告：【${notice.title}】，请尽快查阅`,
            link: `/org/notices/${id}`,
          })),
        );
      }
      await tx
        .insert(noticeRemindLogs)
        .values({ noticeId: id, remindedBy: user.id });
    });
    await this.writeLog('notice.remind', user.id, {
      id,
      remindedCount: unreadUserIds.length,
    });
    return { remindedCount: unreadUserIds.length };
  }

  /** 范围解析（notice id → scope 行 → userIds） */
  private async resolveScopeIds(noticeId: string): Promise<string[]> {
    const scopeRows = await db
      .select()
      .from(noticeScopes)
      .where(eq(noticeScopes.noticeId, noticeId));
    return resolveScopeUserIds(
      scopeRows.map((r) => ({
        scopeType: r.scopeType as 'dept' | 'post' | 'user',
        targetId: r.targetId,
      })),
    );
  }

  /** 定时发布扫描：draft 且 publish_time <= now → published + 通知（@Cron 调用） */
  async publishDueNotices(): Promise<number> {
    const due = await db
      .select()
      .from(notices)
      .where(
        and(
          isNull(notices.deletedAt),
          eq(notices.status, 'draft'),
          lte(notices.publishTime, new Date()),
        ),
      );
    let published = 0;
    for (const notice of due) {
      try {
        // 条件更新 + 范围内站内信同一事务：通知写失败整条回滚，下一轮扫描重试；
        // 单条失败只记日志并继续，避免一条坏数据中断整批定时发布。
        const publishedNow = await db.transaction(async (tx) => {
          const updated = await tx
            .update(notices)
            .set({ status: 'published' })
            .where(and(eq(notices.id, notice.id), eq(notices.status, 'draft')))
            .returning({ id: notices.id });
          if (updated.length === 0) return false;
          await this.notifyScopePublish(
            tx,
            notice.id,
            notice.title,
            notice.content ?? null,
          );
          return true;
        });
        if (!publishedNow) continue;
        // 日志在事务提交后写，避免日志失败影响已提交的发布结果
        await this.writeLog('notice.auto_publish', null, {
          id: notice.id,
          title: notice.title,
        });
        published += 1;
      } catch (err) {
        console.error(`[notices] 定时发布失败 id=${notice.id}:`, err);
      }
    }
    return published;
  }
}
