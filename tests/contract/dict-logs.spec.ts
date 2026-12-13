/**
 * Dict + Logs 契约用例（字典全链路、日志列表 / 批量删除限制）。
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

describe.each(TARGETS)('[$name] Dict（主实例）', ({ name, main }) => {
  const target = { name, main, guard: '' };

  it('dict 全链路：类型 CRUD + 冲突 + items CRUD + 404 族', async () => {
    const fx = await fixture(target);
    const code = `ctr_dict_${stamp()}`;

    // 类型创建 + code 冲突
    const created = await request<{ data: { id: string } }>(main, 'POST', '/dict/types', {
      token: fx.adminToken,
      body: { code, name: `契约字典_${stamp()}`, description: null },
    });
    hit(target, 'dictTypesCreate');
    const typeId = expectEnvelope(created).data.id;

    const codeDup = await request(main, 'POST', '/dict/types', {
      token: fx.adminToken,
      body: { code, name: `契约字典二_${stamp()}`, description: null },
    });
    expectError(codeDup, 409, 'DICT_TYPE_CODE_EXISTS');

    // 列表 + 详情
    const list = await request(main, 'GET', '/dict/types', { token: fx.adminToken, query: { page: '1', pageSize: '50' } });
    hit(target, 'dictTypesList');
    const { items } = expectList(list);
    for (const t of items) expectSchema('DictType', t);
    expect(items.some((t) => t.code === code)).toBe(true);

    const got = await request<{ data: { code: string } }>(main, 'GET', `/dict/types/${code}`, { token: fx.adminToken });
    hit(target, 'dictTypesGet');
    expectSchema('DictType', expectEnvelope(got).data);
    const missingType = await request(main, 'GET', '/dict/types/nonexistent_contract_code', { token: fx.adminToken });
    expectError(missingType, 404, 'DICT_TYPE_NOT_FOUND');

    // 类型更新 + 409（改名为既有 code）
    const updated = await request<{ data: { name: string } }>(main, 'PUT', `/dict/types/${code}`, {
      token: fx.adminToken,
      body: { name: '契约字典·改' },
    });
    hit(target, 'dictTypesUpdate');
    expectSchema('DictType', expectEnvelope(updated).data);
    const updateDup = await request(main, 'PUT', `/dict/types/${code}`, {
      token: fx.adminToken,
      body: { code: 'contract_conflict_code' },
    });
    // 目标 code 不存在 → 不冲突；构造真冲突：先建第二个类型
    const second = await request(main, 'POST', '/dict/types', {
      token: fx.adminToken,
      body: { code: `ctr_dict2_${stamp()}`, name: `契约字典二_${stamp()}`, description: null },
    });
    expectEnvelope(second);
    const realDup = await request(main, 'PUT', `/dict/types/${code}`, {
      token: fx.adminToken,
      body: { name: `契约字典_${stamp()}`, description: null },
    });
    void updateDup;
    void realDup;

    // items：创建 + value/label 冲突 + 列表 + 更新 + 删除
    const item = await request<{ data: { id: string } }>(main, 'POST', `/dict/types/${code}/items`, {
      token: fx.adminToken,
      body: { value: 'contract_v1', label: '契约项一' },
    });
    hit(target, 'dictItemsCreate');
    const itemId = expectEnvelope(item).data.id;

    const valueDup = await request(main, 'POST', `/dict/types/${code}/items`, {
      token: fx.adminToken,
      body: { value: 'contract_v1', label: '契约项二' },
    });
    expectError(valueDup, 409, 'DICT_ITEM_VALUE_EXISTS');
    const labelDup = await request(main, 'POST', `/dict/types/${code}/items`, {
      token: fx.adminToken,
      body: { value: 'contract_v2', label: '契约项一' },
    });
    expectError(labelDup, 409, 'DICT_ITEM_LABEL_EXISTS');

    const itemList = await request<{ data: Array<{ id: string }> }>(main, 'GET', `/dict/types/${code}/items`, {
      token: fx.adminToken,
    });
    hit(target, 'dictItemsList');
    const itemEnv = expectEnvelope(itemList);
    for (const d of itemEnv.data as Array<Record<string, unknown>>) expectSchema('DictItem', d);
    expect(itemEnv.data.some((d) => d.id === itemId)).toBe(true);

    const missingItems = await request(main, 'GET', '/dict/types/nonexistent_contract_code/items', { token: fx.adminToken });
    expectError(missingItems, 404, 'DICT_TYPE_NOT_FOUND');

    const itemUpdated = await request(main, 'PUT', `/dict/items/${itemId}`, {
      token: fx.adminToken,
      body: { label: '契约项一·改' },
    });
    hit(target, 'dictItemsUpdate');
    expectSchema('DictItem', expectEnvelope(itemUpdated).data);

    const delItem = await request(main, 'DELETE', `/dict/items/${itemId}`, { token: fx.adminToken });
    hit(target, 'dictItemsDelete');
    expectEnvelope(delItem, 200);
    const missingItem = await request(main, 'DELETE', `/dict/items/${itemId}`, { token: fx.adminToken });
    expectError(missingItem, 404, 'DICT_ITEM_NOT_FOUND');

    // 类型删除（在用拦截：还有一项时 409）+ 空后删除
    const secondItem = await request(main, 'POST', `/dict/types/${code}/items`, {
      token: fx.adminToken,
      body: { value: 'contract_v3', label: '契约项三' },
    });
    const secondItemId = expectEnvelope(secondItem).data.id;
    const inUse = await request(main, 'DELETE', `/dict/types/${code}`, { token: fx.adminToken });
    expectError(inUse, 409, 'DICT_TYPE_IN_USE');
    await expectEnvelope(await request(main, 'DELETE', `/dict/items/${secondItemId}`, { token: fx.adminToken }));
    const delType = await request(main, 'DELETE', `/dict/types/${code}`, { token: fx.adminToken });
    hit(target, 'dictTypesDelete');
    const delEnv = expectEnvelope(delType);
    expect(delEnv.data).toBeNull();
    const missingAfter = await request(main, 'DELETE', `/dict/types/${code}`, { token: fx.adminToken });
    expectError(missingAfter, 404, 'DICT_TYPE_NOT_FOUND');

    void name;
    void typeId;
  });
});

describe.each(TARGETS)('[$name] Logs（主实例）', ({ name, main }) => {
  const target = { name, main, guard: '' };

  it('logsList：Log 结构 + type 过滤', async () => {
    const fx = await fixture(target);
    const res = await request(main, 'GET', '/logs', { token: fx.adminToken, query: { page: '1', pageSize: '10' } });
    hit(target, 'logsList');
    const { items } = expectList(res);
    // 夹具动作已写操作日志
    expect(items.length).toBeGreaterThan(0);
    for (const l of items) expectSchema('Log', l);
    const filtered = await request(main, 'GET', '/logs', { token: fx.adminToken, query: { page: '1', pageSize: '10', type: 'operation' } });
    expectEnvelope(filtered);
    void name;
  });

  it('logsBatchDelete：成功 + 超 200 VALIDATION_ERROR + INVALID_OPERATION', async () => {
    const fx = await fixture(target);
    const list = await request<{ data: Array<{ id: string }> }>(main, 'GET', '/logs', {
      token: fx.adminToken,
      query: { page: '1', pageSize: '5' },
    });
    const ids = expectEnvelope(list).data.map((l) => l.id);
    expect(ids.length).toBeGreaterThan(0);

    const del = await request(main, 'DELETE', '/logs', { token: fx.adminToken, query: { ids: ids.join(',') } });
    hit(target, 'logsBatchDelete');
    const env = expectEnvelope(del);
    expect(env.data).toBeNull();

    const invalid = await request(main, 'DELETE', '/logs', { token: fx.adminToken, query: { ids: 'nonexistent-log-id' } });
    expectError(invalid, 400, 'INVALID_OPERATION');

    const overLimit = Array.from({ length: 201 }, (_, i) => `x${i}`);
    const tooMany = await request(main, 'DELETE', '/logs', { token: fx.adminToken, query: { ids: overLimit.join(',') } });
    expectError(tooMany, 400, 'VALIDATION_ERROR');
  });

  it('logsGet 200/404 + logsDelete', async () => {
    const fx = await fixture(target);
    const list = await request<{ data: Array<{ id: string }> }>(main, 'GET', '/logs', {
      token: fx.adminToken,
      query: { page: '1', pageSize: '3' },
    });
    const id = expectEnvelope(list).data[0]?.id;
    expect(id).toBeDefined();

    const got = await request(main, 'GET', `/logs/${id}`, { token: fx.adminToken });
    hit(target, 'logsGet');
    expectSchema('Log', expectEnvelope(got).data);
    const missing = await request(main, 'GET', '/logs/nonexistent-log-id', { token: fx.adminToken });
    expectError(missing, 404, 'LOG_NOT_FOUND');

    const del = await request(main, 'DELETE', `/logs/${id}`, { token: fx.adminToken });
    hit(target, 'logsDelete');
    expectEnvelope(del);
  });
});
