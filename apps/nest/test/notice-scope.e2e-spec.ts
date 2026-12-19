import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { nanoid } from 'nanoid';

import { pool } from '@/db/client';
import { Permissions } from '@/db/schema/permissions.enum';
import { ensureUserWithRoles, TEST_PASSWORD } from './setup/fixtures';
import { api, closeTestApp, createTestApp, login, type TestApp } from './setup/test-app';

/**
 * 审计修复回归（2026-12）：
 * A. 公告部门范围方向——父部门发布的公告对子部门成员可见（祖先链匹配）；
 * B. 编辑 / 撤回写后 403——只有 EDIT 没有 SEARCH 的操作者编辑草稿返回 200，
 *    而 GET 详情的可见性语义保持不变。
 */
describe('notice dept scope & edit-only e2e', () => {
  let app: TestApp;
  let adminId: string;

  const suffix = `${process.pid}`;
  const parentDeptId = `e2e_notice_parent_${suffix}`;
  const childDeptId = `e2e_notice_child_${suffix}`;
  const childUsername = `e2e_notice_child_user_${suffix}`;
  const editUsername = `e2e_notice_edit_user_${suffix}`;
  const editRoleCode = `e2e_notice_edit_${suffix}`;
  const parentNoticeId = `e2e_notice_parent_notice_${suffix}`;
  const draftNoticeId = `e2e_notice_edit_draft_${suffix}`;
  let childUserId = '';
  let editUserId = '';
  let editRoleId = '';

  beforeAll(async () => {
    app = await createTestApp();
    const admin = await login(app, 'admin', 'admin123');
    adminId = admin.user.id;

    // 部门树：父 → 子；子部门成员用于验证祖先链可见性
    await pool.query(
      `insert into depts (id, name, parent_id, sort, status)
       values ($1, $2, null, 0, 'enabled')`,
      [parentDeptId, `E2E 公告父部门 ${suffix}`],
    );
    await pool.query(
      `insert into depts (id, name, parent_id, sort, status)
       values ($1, $2, $3, 0, 'enabled')`,
      [childDeptId, `E2E 公告子部门 ${suffix}`, parentDeptId],
    );

    childUserId = await ensureUserWithRoles(childUsername, []);
    await pool.query('update users set dept_id = $1 where id = $2', [
      childDeptId,
      childUserId,
    ]);

    await pool.query(
      `insert into notices (id, title, content, publisher_id, status, publish_time)
       values ($1, $2, '<p>父部门公告</p>', $3, 'published', now())`,
      [parentNoticeId, `E2E 父部门公告 ${suffix}`, adminId],
    );
    await pool.query(
      `insert into notice_scopes (id, notice_id, scope_type, target_id)
       values ($1, $2, 'dept', $3)`,
      [nanoid(), parentNoticeId, parentDeptId],
    );

    // EDIT-only 角色：只授公告菜单 EDIT 位（4n），不给 SEARCH
    editRoleId = nanoid();
    await pool.query(
      `insert into roles (id, name, code, description, enabled, sort)
       values ($1, $2, $3, $4, true, 900)`,
      [editRoleId, `E2E 公告编辑角色 ${suffix}`, editRoleCode, 'e2e：仅公告 EDIT 位'],
    );
    const { rows: menuRows } = await pool.query<{ id: string }>(
      "select id from menus where i18n_key = 'menu.notices' limit 1",
    );
    expect(menuRows.length).toBe(1);
    await pool.query(
      'insert into role_menus (role_id, menu_id, permissions) values ($1, $2, $3)',
      [editRoleId, menuRows[0].id, Permissions.EDIT.bits.toString()],
    );
    editUserId = await ensureUserWithRoles(editUsername, [editRoleId]);

    await pool.query(
      `insert into notices (id, title, content, publisher_id, status, publish_time)
       values ($1, $2, '<p>草稿</p>', $3, 'draft', now() + interval '1 hour')`,
      [draftNoticeId, `E2E 编辑草稿 ${suffix}`, editUserId],
    );
  });

  afterAll(async () => {
    await pool.query('delete from notices where id = any($1::text[])', [
      [parentNoticeId, draftNoticeId],
    ]);
    await pool.query('delete from users where id = any($1::text[])', [
      [childUserId, editUserId],
    ]);
    await pool.query('delete from roles where id = $1', [editRoleId]);
    await pool.query('delete from depts where id = any($1::text[])', [
      [childDeptId, parentDeptId],
    ]);
    await closeTestApp(app);
  });

  it('父部门发布的公告对子部门成员可见（祖先链匹配）', async () => {
    const session = await login(app, childUsername, TEST_PASSWORD);
    const response = await api(app, 'GET', '/notices/mine', {
      token: session.accessToken,
    });
    expect(response.status).toBe(200);
    const body = response.body as {
      data: { id: string }[];
      pagination: { total: number };
    };
    expect(body.data.map((row) => row.id)).toContain(parentNoticeId);
    expect(body.pagination.total).toBeGreaterThanOrEqual(1);
  });

  it('只有 EDIT 没有 SEARCH 的角色编辑草稿返回 200（写后管理视图）', async () => {
    const session = await login(app, editUsername, TEST_PASSWORD);
    const response = await api(app, 'PUT', `/notices/${draftNoticeId}`, {
      token: session.accessToken,
      body: { title: `E2E 编辑草稿已更新 ${suffix}` },
    });
    expect(response.status).toBe(200);
    expect((response.body as { data: { title: string } }).data.title).toBe(
      `E2E 编辑草稿已更新 ${suffix}`,
    );

    // GET 详情的可见性语义不变：无 SEARCH 位且公告为 draft → 403
    const detail = await api(app, 'GET', `/notices/${draftNoticeId}`, {
      token: session.accessToken,
    });
    expect(detail.status).toBe(403);
    expect((detail.body as { code: string }).code).toBe('NOTICE_NOT_VISIBLE');
  });
});