/**
 * 契约加载与 Schema 校验（依赖评审定稿：ajv 8 + 本文件的 3.0→JSON Schema 最小转换层）。
 *
 * 转换规则（真实契约原型验证通过，含递归 $ref 与 allOf）：
 * - `$ref: '#/components/schemas/X'` → `#/definitions/X`（挂 $id: contract 的根 schema）；
 * - `nullable: true`：type 展开为 [T, 'null']；有 enum 时 enum 追加 null
 *   （`gender` 的 nullable+type+enum 组合是初版原型的漏网处，已修正）；
 * - `additionalProperties: false`：契约实体视为封闭对象，响应多出的键视为漂移；
 * - format / example / description 剥离（只做结构校验）。
 *
 * 契约文件跨仓引用 apps/nest/openapi/openapi.yaml（类型与断言共用同一真源）。
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { parse } from 'yaml';
import Ajv from 'ajv';

const HERE = dirname(fileURLToPath(import.meta.url));
const CONTRACT_PATH = resolve(HERE, '../../..', 'apps/nest/openapi/openapi.yaml');

export const contract = parse(readFileSync(CONTRACT_PATH, 'utf8')) as {
  info: { version: string };
  paths: Record<string, Record<string, { operationId?: string }>>;
  components: { schemas: Record<string, unknown> };
};

function convert(schema: any, insideAllOf = false): any {
  if (schema == null) return schema;
  if (schema.$ref) {
    return { $ref: schema.$ref.replace('#/components/schemas/', '#/definitions/') };
  }
  const out = { ...schema };
  delete out.example;
  delete out.examples;
  delete out.description;
  delete out.format;
  if (out.nullable) {
    if (out.enum) out.enum = [...out.enum, null];
    if (out.type) out.type = Array.isArray(out.type) ? [...out.type, 'null'] : [out.type, 'null'];
    delete out.nullable;
  }
  if (out.type === 'object' && out.properties) {
    out.properties = Object.fromEntries(Object.entries(out.properties).map(([k, v]) => [k, convert(v)]));
    // 组合 schema（allOf）的成员不能各自封闭：NoticeDetail = Notice & {scopes} 这类
    // 写法下，成员若都 additionalProperties:false 会互相拒绝对方的属性
    if (!insideAllOf) out.additionalProperties = false;
  }
  if (out.type === 'array' && out.items) out.items = convert(out.items);
  if (out.allOf) out.allOf = out.allOf.map((member: unknown) => convert(member, true));
  if (out.oneOf) out.oneOf = out.oneOf.map((member: unknown) => convert(member, insideAllOf));
  if (out.anyOf) out.anyOf = out.anyOf.map((member: unknown) => convert(member, insideAllOf));
  return out;
}

const definitions: Record<string, unknown> = {};
for (const [name, schema] of Object.entries(contract.components.schemas)) {
  definitions[name] = convert(schema);
}

const ajv = new Ajv({ allErrors: true, strict: false });
ajv.addSchema({ $id: 'contract', definitions });

const compiled = new Map<string, ReturnType<Ajv['compile']>>();

function validator(name: string) {
  let v = compiled.get(name);
  if (!v) {
    v = ajv.compile({ $ref: `contract#/definitions/${name}` });
    compiled.set(name, v);
  }
  return v;
}

/** 按契约命名 schema 校验数据；失败抛出含 ajv 错误摘要的异常（进 vitest 断言输出） */
export function expectSchema(name: string, data: unknown): void {
  const v = validator(name);
  const ok = v(data);
  if (!ok) {
    const summary = (v.errors ?? [])
      .slice(0, 8)
      .map((e) => {
        const extra = e.keyword === 'additionalProperties' ? `（多出键: ${(e.params as { additionalProperty?: string }).additionalProperty}）` : '';
        return `${e.instancePath || '/'} ${e.message}${extra}`;
      })
      .join('; ');
    const preview = JSON.stringify(data).slice(0, 400);
    throw new Error(`schema 校验失败 [${name}]: ${summary} | data=${preview}`);
  }
}

/**
 * 忽略指定顶层键后按契约校验？
 * —— 已删除（2026-12-13 阶段一验收）：它只为 GAP-REPORT §8 的两处已登记缺口
 * （Nest 写操作泄漏 passwordHash、Dept 缺 leaderAvatar）临时放宽，两处均已修好，
 * 套件全量恢复严格 expectSchema。若将来再次需要放宽，先登记缺口再引入，
 * 不要直接复用本函数的旧写法（它会让「响应多出键」这类漂移静默通过）。
 */

export const CONTRACT_VERSION = contract.info.version;
