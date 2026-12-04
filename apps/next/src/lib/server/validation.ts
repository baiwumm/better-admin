/** 路由层基础类型校验（与 Nest DTO 的高风险口径对齐）。 */

export function isStringArray(value: unknown): value is string[] {
  return (
    Array.isArray(value) && value.every((item) => typeof item === "string")
  );
}

export function isEntryDate(value: unknown): value is string {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

/** 可选布尔字段必须为 true/false；字符串 "false" 不得被强转为 true。 */
export function findInvalidBooleanField(
  body: Record<string, unknown>,
  fields: readonly string[],
): string | null {
  for (const field of fields) {
    if (body[field] !== undefined && typeof body[field] !== "boolean") {
      return field;
    }
  }

  return null;
}
