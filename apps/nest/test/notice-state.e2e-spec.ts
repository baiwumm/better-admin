import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { pool } from '@/db/client';
import { api, closeTestApp, createTestApp, login, type TestApp } from './setup/test-app';

describe('notice state machine e2e', () => {
  let app: TestApp;
  let token: string;
  let adminId: string;
  const noticeId = `m10_withdraw_${process.pid}`;
  const draftId = `m10_draft_${process.pid}`;

  beforeAll(async () => {
    app = await createTestApp();
    const session = await login(app, 'admin', 'admin123');
    token = session.accessToken;
    adminId = session.user.id;
    for (const [id, status] of [
      [noticeId, 'published'],
      [draftId, 'draft'],
    ] as const) {
      await pool.query(
        `insert into notices (id, title, content, publisher_id, status, publish_time)
         values ($1, $2, '<p>m10</p>', $3, $4, now() - interval '1 hour')`,
        [id, `M10 ${status}`, adminId, status],
      );
    }
    await pool.query(
      `insert into notifications (id, recipient_id, type, title, link)
       values ($1, $2, 'notice_publish', 'M10', $3)`,
      [`${noticeId}_notification`, adminId, `/org/notices/${noticeId}`],
    );
  });

  afterAll(async () => {
    await pool.query('delete from notifications where link = $1', [`/org/notices/${noticeId}`]);
    await pool.query('delete from notices where id = any($1::text[])', [[noticeId, draftId]]);
    await closeTestApp(app);
  });

  it('撤回公告同事务清理对应站内信', async () => {
    const response = await api(app, 'POST', `/notices/${noticeId}/withdraw`, { token });
    expect(response.status).toBe(200);

    const notice = await pool.query('select status from notices where id = $1', [noticeId]);
    const notifications = await pool.query(
      'select count(*)::int as count from notifications where link = $1',
      [`/org/notices/${noticeId}`],
    );
    expect(notice.rows[0].status).toBe('withdrawn');
    expect(notifications.rows[0].count).toBe(0);
  });

  it('非 published 公告催办返回 409 NOTICE_NOT_PUBLISHED', async () => {
    const response = await api(app, 'POST', `/notices/${draftId}/remind`, { token });
    expect(response.status).toBe(409);
    expect((response.body as { code: string }).code).toBe('NOTICE_NOT_PUBLISHED');
  });
});
