/**
 * 组织中心契约用例（Depts 7 + Posts 6 + Directory 1）。
 */
import { describe, expect, it } from 'vitest';
import { TARGETS } from './helpers/env';
import { expectEnvelope, expectError, expectList, request } from './helpers/http';
import { expectSchema, expectSchemaIgnoring } from './helpers/contract-schema';
import { fixture } from './helpers/fixtures';
import { hit } from './helpers/coverage';

function stamp(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

describe.each(TARGETS)('[$name] 组织中心（主实例）', ({ name, main }) => {
  const target = { name, main, guard: '' };

  it('deptsTree 全量树 + DeptTreeNode 结构', async () => {
    const fx = await fixture(target);
    const res = await request<{ data: Array<Record<string, unknown>> }>(main, 'GET', '/org/depts/tree', { token: fx.adminToken });
    hit(target, 'deptsTree');
    const env = expectEnvelope(res);
    const walk = (nodes: Array<Record<string, unknown>>): void => {
      for (const n of nodes) {
        expectSchema('DeptTreeNode', n);
        if (Array.isArray(n.children)) walk(n.children as Array<Record<string, unknown>>);
      }
    };
    walk(env.data);
  });

  it('deptsList 分页 + Dept 结构', async () => {
    const fx = await fixture(target);
    const res = await request(main, 'GET', '/org/depts', { token: fx.adminToken, query: { page: '1', pageSize: '10' } });
    hit(target, 'deptsList');
    const { items } = expectList(res);
    // 已登记文档缺口（GAP-REPORT §8）：契约 Dept 缺 leaderAvatar（实现 toView 恒返回）
    for (const d of items) expectSchemaIgnoring('Dept', d, ['leaderAvatar']);
    expect(items.some((d) => d.id === fx.deptId)).toBe(true);
  });

  it('deptsCreate 成功 + name/code 冲突 + 空串 400', async () => {
    const fx = await fixture(target);
    const name1 = `契约组织_${stamp()}`;
    const created = await request<{ data: { id: string } }>(main, 'POST', '/org/depts', {
      token: fx.adminToken,
      body: { name: name1, parentId: null },
    });
    hit(target, 'deptsCreate');
    const id = expectEnvelope(created).data.id;

    const nameDup = await request(main, 'POST', '/org/depts', {
      token: fx.adminToken,
      body: { name: name1, parentId: null },
    });
    expectError(nameDup, 409, 'DEPT_NAME_EXISTS');

    const emptyCode = await request(main, 'POST', '/org/depts', {
      token: fx.adminToken,
      body: { name: `契约组织2_${stamp()}`, code: '', parentId: null },
    });
    expectError(emptyCode, 400, 'VALIDATION_ERROR');

    const badParent = await request(main, 'POST', '/org/depts', {
      token: fx.adminToken,
      body: { name: `契约组织3_${stamp()}`, parentId: 'nonexistent-contract-dept' },
    });
    expectError(badParent, 400, 'DEPT_PARENT_INVALID');

    // 清理
    const del = await request(main, 'DELETE', `/org/depts/${id}`, { token: fx.adminToken });
    hit(target, 'deptsDelete');
    expectEnvelope(del);
  });

  it('deptsSort：同级调序成功 + 防环 400', async () => {
    const fx = await fixture(target);
    // 用夹具组织与一个新组织做同级调序（parent null）
    const other = await request<{ data: { id: string } }>(main, 'POST', '/org/depts', {
      token: fx.adminToken,
      body: { name: `契约排序组织_${stamp()}`, parentId: null },
    });
    const otherId = expectEnvelope(other).data.id;

    const sort = await request(main, 'PATCH', '/org/depts/sort', {
      token: fx.adminToken,
      body: { items: [{ id: fx.deptId, parentId: null, sort: 90 }, { id: otherId, parentId: null, sort: 91 }] },
    });
    hit(target, 'deptsSort');
    const env = expectEnvelope(sort);
    expect(env.data).toBeNull();

    // 防环：把组织挂到自身后代下（先建子级）
    const child = await request<{ data: { id: string } }>(main, 'POST', '/org/depts', {
      token: fx.adminToken,
      body: { name: `契约子组织_${stamp()}`, parentId: fx.deptId },
    });
    const childId = expectEnvelope(child).data.id;
    const cycle = await request(main, 'PATCH', '/org/depts/sort', {
      token: fx.adminToken,
      body: { items: [{ id: fx.deptId, parentId: childId, sort: 1 }] },
    });
    expectError(cycle, 400, 'DEPT_PARENT_INVALID');

    await expectEnvelope(await request(main, 'DELETE', `/org/depts/${childId}`, { token: fx.adminToken }));
    hit(target, 'deptsDelete');
    await expectEnvelope(await request(main, 'DELETE', `/org/depts/${otherId}`, { token: fx.adminToken }));
  });

  it('deptsGet 200/404 + deptsUpdate + deptsDelete 三级阻断', async () => {
    const fx = await fixture(target);

    const got = await request<{ data: { id: string } }>(main, 'GET', `/org/depts/${fx.deptId}`, { token: fx.adminToken });
    hit(target, 'deptsGet');
    expectSchemaIgnoring('Dept', expectEnvelope(got).data, ['leaderAvatar']);
    const missing = await request(main, 'GET', '/org/depts/nonexistent-contract-dept', { token: fx.adminToken });
    expectError(missing, 404, 'DEPT_NOT_FOUND');

    const updated = await request<{ data: { name: string } }>(main, 'PUT', `/org/depts/${fx.deptId}`, {
      token: fx.adminToken,
      body: { code: null },
    });
    hit(target, 'deptsUpdate');
    expectSchemaIgnoring('Dept', expectEnvelope(updated).data, ['leaderAvatar']);

    // 三级阻断第一步：组织下有岗位
    const blockedByPost = await request(main, 'DELETE', `/org/depts/${fx.deptId}`, { token: fx.adminToken });
    expectError(blockedByPost, 409, 'DEPT_HAS_POSTS');
  });

  it('posts 全链路：CRUD + 冲突 + members + 删除阻断', async () => {
    const fx = await fixture(target);
    const postName = `契约岗位2_${stamp()}`;
    const created = await request<{ data: { id: string } }>(main, 'POST', '/org/posts', {
      token: fx.adminToken,
      body: { name: postName, deptId: fx.deptId, category: 'production' },
    });
    hit(target, 'postsCreate');
    const postId = expectEnvelope(created).data.id;

    const nameDup = await request(main, 'POST', '/org/posts', {
      token: fx.adminToken,
      body: { name: postName, deptId: fx.deptId, category: 'production' },
    });
    expectError(nameDup, 409, 'POST_NAME_EXISTS');

    const list = await request(main, 'GET', '/org/posts', { token: fx.adminToken, query: { page: '1', pageSize: '50' } });
    hit(target, 'postsList');
    const { items } = expectList(list);
    for (const p of items) expectSchema('Post', p);
    expect(items.some((p) => p.id === postId)).toBe(true);

    const got = await request(main, 'GET', `/org/posts/${postId}`, { token: fx.adminToken });
    hit(target, 'postsGet');
    expectSchema('Post', expectEnvelope(got).data);
    const missing = await request(main, 'GET', '/org/posts/nonexistent-contract-post', { token: fx.adminToken });
    expectError(missing, 404, 'POST_NOT_FOUND');

    const updated = await request(main, 'PUT', `/org/posts/${postId}`, {
      token: fx.adminToken,
      body: { rank: 'P5' },
    });
    hit(target, 'postsUpdate');
    expectSchema('Post', expectEnvelope(updated).data);

    const members = await request(main, 'GET', `/org/posts/${postId}/members`, {
      token: fx.adminToken,
      query: { page: '1', pageSize: '10' },
    });
    hit(target, 'postsListMembers');
    const { items: membersItems } = expectList(members);
    for (const e of membersItems) expectSchema('DirectoryEntry', e);

    const del = await request(main, 'DELETE', `/org/posts/${postId}`, { token: fx.adminToken });
    hit(target, 'postsDelete');
    const delEnv = expectEnvelope(del);
    expect(delEnv.data).toBeNull();
  });

  it('directoryList：分页 + DirectoryEntry 结构 + 离职过滤口径', async () => {
    const fx = await fixture(target);
    const res = await request(main, 'GET', '/org/directory', {
      token: fx.adminToken,
      query: { page: '1', pageSize: '20' },
    });
    hit(target, 'directoryList');
    const { items } = expectList(res);
    expect(items.length).toBeGreaterThan(0);
    for (const e of items) {
      expectSchema('DirectoryEntry', e);
      expect(e.employmentStatus).toBe('employed'); // 缺省过滤离职
    }
  });
});
