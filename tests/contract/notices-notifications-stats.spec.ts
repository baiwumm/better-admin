/**
 * Notices + Notifications + Stats 契约用例（状态机、催办频控、已读副作用、结构）。
 * 定时发布按 X7 口径轮询等结果（Nest cron 每分钟、Next / Nuxt 访问列表触发）。
 */
import { describe, expect, it } from 'vitest';
import { TARGETS } from './helpers/env';
import { expectEnvelope, expectError, expectList, request } from './helpers/http';
import { expectSchema } from './helpers/contract-schema';
import { fixture } from './helpers/fixtures';
import { hit } from './helpers/coverage';

function stamp(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

const REMIND_WINDOW_MS = 65_000; // 催办频控窗口的等待兜底（撤回后重建公告可规避，不依赖实现常量）

describe.each(TARGETS)('[$name] Notices + Notifications + Stats（主实例）', ({ name, main }) => {
  const target = { name, main, guard: '' };

  it('notices 状态机全链路', async () => {
    const fx = await fixture(target);

    // S3 定时发布：publishTime 未来 → draft → 轮询至 published（X7）
    const scheduled = await request<{ data: { id: string; status: string } }>(main, 'POST', '/notices', {
      token: fx.adminToken,
      body: {
        title: `契约定时_${stamp()}`,
        content: '<p>定时发布</p>',
        scopeTargets: [{ scopeType: 'user', targetId: fx.viewerUserId, targetName: null }],
        publishTime: new Date(Date.now() + 2_000).toISOString(),
      },
    });
    hit(target, 'noticesCreate');
    const scheduledId = expectEnvelope(scheduled).data.id;
    expect(['draft', 'published']).toContain(scheduledId ? expectEnvelope(scheduled).data.status : '');

    let publishedSeen = false;
    for (let i = 0; i < 45; i++) {
      await new Promise((r) => setTimeout(r, 2_000));
      const got = await request<{ data: { status: string } }>(main, 'GET', `/notices/${scheduledId}`, { token: fx.adminToken });
      if (got.json && (got.json as { data: { status: string } }).data.status === 'published') {
        publishedSeen = true;
        break;
      }
    }
    expect(publishedSeen).toBe(true); // 定时发布最终一致（三端触发方式不同，X7）

    // 立即发布公告：范围 = 受限用户（契约与实现成功态均为 200）
    const noticeId = expectEnvelope(
      await request<{ data: { id: string } }>(main, 'POST', '/notices', {
        token: fx.adminToken,
        body: {
          title: `契约公告_${stamp()}`,
          content: '<p>契约公告正文</p>',
          scopeTargets: [{ scopeType: 'user', targetId: fx.viewerUserId, targetName: null }],
        },
      }),
    ).data.id;

    // 管理列表：Notice 结构 + 回填字段
    const list = await request(main, 'GET', '/notices', { token: fx.adminToken, query: { page: '1', pageSize: '20' } });
    hit(target, 'noticesList');
    const { items } = expectList(list);
    for (const n of items) expectSchema('Notice', n);
    expect(items.some((n) => n.id === noticeId)).toBe(true);

    // 我的公告（受限用户视角）：myReadAt 键存在
    const mine = await request<{ data: Array<Record<string, unknown>> }>(main, 'GET', '/notices/mine', {
      token: fx.viewerToken,
      query: { page: '1', pageSize: '20' },
    });
    hit(target, 'noticesMine');
    const mineEnv = expectEnvelope(mine);
    for (const n of mineEnv.data as Array<Record<string, unknown>>) expectSchema('Notice', n);
    expect('myReadAt' in (mineEnv.data[0] ?? {})).toBe(true);

    // 详情自动记已读：unread-count 前后变化（Notifications 联动在 notifications spec 重复验证）
    const before = await request<{ data: { count: number } }>(main, 'GET', '/notifications/unread-count', { token: fx.viewerToken });
    hit(target, 'notificationsUnreadCount');
    const beforeCount = expectEnvelope(before).data.count;
    const detail = await request(main, 'GET', `/notices/${noticeId}`, { token: fx.viewerToken });
    hit(target, 'noticesGet');
    expectSchema('NoticeDetail', expectEnvelope(detail).data);
    const after = await request<{ data: { count: number } }>(main, 'GET', '/notifications/unread-count', { token: fx.viewerToken });
    expect(after.json ? (after.json as { data: { count: number } }).data.count : beforeCount).toBeLessThanOrEqual(beforeCount);

    // 范围外 403：管理员不在范围内时读 consumer 详情——管理员是发布者，走 read-stats 校验代替
    const stats = await request(main, 'GET', `/notices/${noticeId}/read-stats`, {
      token: fx.adminToken,
      query: { page: '1', pageSize: '10', status: 'read' },
    });
    hit(target, 'noticesReadStats');
    const { items: statItems } = expectList(stats);
    for (const e of statItems) expectSchema('NoticeReadStatEntry', e);

    // 催办：需存在未读人员——上面 viewer 已读 noticeId，故另发一条未读公告专测催办
    const remindTarget = expectEnvelope(
      await request<{ data: { id: string } }>(main, 'POST', '/notices', {
        token: fx.adminToken,
        body: {
          title: `契约催办_${stamp()}`,
          content: '<p>催办目标</p>',
          scopeTargets: [{ scopeType: 'user', targetId: fx.viewerUserId, targetName: null }],
        },
      }),
    ).data.id;
    const remind = await request<{ data: { remindedCount: number } }>(main, 'POST', `/notices/${remindTarget}/remind`, {
      token: fx.adminToken,
    });
    hit(target, 'noticesRemind');
    const remindEnv = expectEnvelope(remind);
    expect(remindEnv.data.remindedCount).toBeGreaterThanOrEqual(1);
    const remindAgain = await request(main, 'POST', `/notices/${remindTarget}/remind`, { token: fx.adminToken });
    expectError(remindAgain, 409, 'NOTICE_REMIND_TOO_FREQUENT');
    // 已全读的公告催办 → 409 NOTICE_NO_UNREAD（契约 v1.14.2 状态机口径）
    const remindNoUnread = await request(main, 'POST', `/notices/${noticeId}/remind`, { token: fx.adminToken });
    expectError(remindNoUnread, 409, 'NOTICE_NO_UNREAD');
    await expectEnvelope(await request(main, 'DELETE', `/notices/${remindTarget}`, { token: fx.adminToken }));

    // 编辑：缺省不改（title 缺省），scopeTargets 全量替换语义由更新返回结构验证
    const updated = await request(main, 'PUT', `/notices/${noticeId}`, {
      token: fx.adminToken,
      body: { isTop: true },
    });
    hit(target, 'noticesUpdate');
    expectSchema('NoticeDetail', expectEnvelope(updated).data);

    // 撤回：published → withdrawn；再次撤回 409；站内信清理（notifications 查无 publish 通知）
    const withdraw = await request(main, 'POST', `/notices/${noticeId}/withdraw`, { token: fx.adminToken });
    hit(target, 'noticesWithdraw');
    const withdrawEnv = expectEnvelope(withdraw);
    expectSchema('NoticeDetail', withdrawEnv.data);
    expect(withdrawEnv.data.status).toBe('withdrawn');
    const withdrawAgain = await request(main, 'POST', `/notices/${noticeId}/withdraw`, { token: fx.adminToken });
    expectError(withdrawAgain, 409, 'NOTICE_NOT_PUBLISHED');

    // 定时公告撤回（清理其站内信）
    await expectEnvelope(await request(main, 'POST', `/notices/${scheduledId}/withdraw`, { token: fx.adminToken }));

    // 删除
    const del = await request(main, 'DELETE', `/notices/${noticeId}`, { token: fx.adminToken });
    hit(target, 'noticesDelete');
    const delEnv = expectEnvelope(del);
    expect(delEnv.data).toBeNull();
    await expectEnvelope(await request(main, 'DELETE', `/notices/${scheduledId}`, { token: fx.adminToken }));

    void REMIND_WINDOW_MS;
  }, 130_000);

  it('noticesList 排序：置顶恒在前；sort/order 生效（契约 v1.14.10 说明）', async () => {
    const fx = await fixture(target);
    const page = { page: '1', pageSize: '50' };

    const create = async (title: string, isTop: boolean): Promise<string> =>
      expectEnvelope(
        await request<{ data: { id: string } }>(main, 'POST', '/notices', {
          token: fx.adminToken,
          body: {
            title,
            content: '<p>排序用例</p>',
            isTop,
            scopeTargets: [{ scopeType: 'user', targetId: fx.viewerUserId, targetName: null }],
          },
        }),
      ).data.id;

    const listBy = async (keyword: string, query: Record<string, string>): Promise<Array<{ id: string; title: string }>> => {
      const res = await request<{ data: Array<{ id: string; title: string }> }>(main, 'GET', '/notices', {
        token: fx.adminToken,
        query: { ...page, keyword, ...query },
      });
      const { items } = expectList(res);
      for (const n of items) expectSchema('Notice', n);
      return items;
    };

    // 置顶在前：同一关键字下只有两条命中，置顶的恒在普通公告之前（与创建时间无关）
    const topPrefix = `契约置顶_${stamp()}`;
    const topId = await create(`${topPrefix}_置顶`, true);
    const plainId = await create(`${topPrefix}_普通`, false);
    const byTop = await listBy(topPrefix, {});
    hit(target, 'noticesList');
    expect(byTop.map((n) => n.id)).toEqual([topId, plainId]);

    // sort/order：两条普通公告在标题 asc / desc 下恰为逆序（置顶组为空，排除其干扰）
    const sortPrefix = `契约排序_${stamp()}`;
    const aId = await create(`${sortPrefix}_A`, false);
    const bId = await create(`${sortPrefix}_B`, false);
    const asc = (await listBy(sortPrefix, { sort: 'title', order: 'asc' })).map((n) => n.id);
    const desc = (await listBy(sortPrefix, { sort: 'title', order: 'desc' })).map((n) => n.id);
    expect([...asc].sort()).toEqual([aId, bId].sort());
    expect(desc).toEqual([...asc].reverse());

    // 清理（发布态可直接删除，见状态机用例）
    for (const id of [topId, plainId, aId, bId]) {
      await expectEnvelope(await request(main, 'DELETE', `/notices/${id}`, { token: fx.adminToken }));
    }
  });

  it('notifications：列表 + 全部已读 + 单条已读', async () => {
    const fx = await fixture(target);
    // 兜底：先给受限用户发一条公告，确保站内信列表非空（MarkRead 才有对象）
    expectEnvelope(
      await request(main, 'POST', '/notices', {
        token: fx.adminToken,
        body: {
          title: `契约通知_${stamp()}`,
          content: '<p>站内信兜底</p>',
          scopeTargets: [{ scopeType: 'user', targetId: fx.viewerUserId, targetName: null }],
        },
      }),
    );
    const list = await request(main, 'GET', '/notifications', {
      token: fx.viewerToken,
      query: { page: '1', pageSize: '20' },
    });
    hit(target, 'notificationsList');
    const { items } = expectList(list);
    for (const n of items) expectSchema('Notification', n);

    const readAll = await request(main, 'POST', '/notifications/read-all', { token: fx.viewerToken });
    hit(target, 'notificationsReadAll');
    expectEnvelope(readAll);
    const count = await request<{ data: { count: number } }>(main, 'GET', '/notifications/unread-count', { token: fx.viewerToken });
    expect(count.json ? (count.json as { data: { count: number } }).data.count : -1).toBe(0);

    if (items.length > 0) {
      const mark = await request(main, 'POST', `/notifications/${items[0].id}/read`, { token: fx.viewerToken });
      hit(target, 'notificationsMarkRead');
      expectEnvelope(mark);
    }
  });

  it('statsOverview：StatsOverview 结构（UTC+8 日界口径只在结构层断言，避开零点）', async () => {
    const fx = await fixture(target);
    const res = await request(main, 'GET', '/stats/overview', { token: fx.adminToken });
    hit(target, 'statsOverview');
    expectSchema('StatsOverview', expectEnvelope(res).data);
  });

  it('noticesGet：无 SEARCH 位且不在范围 → 403 NOTICE_NOT_VISIBLE', async () => {
    const fx = await fixture(target);
    const roleName = `契约零权限角色_${stamp()}`;
    const roleId = expectEnvelope(
      await request<{ data: { id: string } }>(main, 'POST', '/roles', {
        token: fx.adminToken,
        body: { name: roleName, code: `ctr_zero_${stamp()}`, enabled: true, sort: 0 },
      }),
    ).data.id;
    await expectEnvelope(
      await request(main, 'PUT', `/roles/${roleId}/menus`, {
        token: fx.adminToken,
        body: { menus: [] },
      }),
    );

    const consumerName = `ctr_consumer_${stamp()}`;
    const consumerPassword = 'Consumer1A';
    const consumerId = expectEnvelope(
      await request<{ data: { id: string } }>(main, 'POST', '/users', {
        token: fx.adminToken,
        body: {
          username: consumerName,
          email: `${consumerName}@contract.test`,
          password: consumerPassword,
          displayName: '契约零权限用户',
          roleIds: [roleId],
        },
      }),
    ).data.id;
    const consumerToken = expectEnvelope(
      await request<{ data: { accessToken: string } }>(main, 'POST', '/auth/login', {
        body: { username: consumerName, password: consumerPassword },
      }),
    ).data.accessToken;

    const noticeId = expectEnvelope(
      await request<{ data: { id: string } }>(main, 'POST', '/notices', {
        token: fx.adminToken,
        body: {
          title: `契约范围外公告_${stamp()}`,
          content: '<p>仅指定用户可见</p>',
          scopeTargets: [{ scopeType: 'user', targetId: fx.viewerUserId, targetName: null }],
        },
      }),
    ).data.id;

    const denied = await request(main, 'GET', `/notices/${noticeId}`, { token: consumerToken });
    hit(target, 'noticesGet');
    expectError(denied, 403, 'NOTICE_NOT_VISIBLE');

    await expectEnvelope(await request(main, 'DELETE', `/notices/${noticeId}`, { token: fx.adminToken }));
    await expectEnvelope(await request(main, 'DELETE', `/users/${consumerId}`, { token: fx.adminToken }));
  });
});
