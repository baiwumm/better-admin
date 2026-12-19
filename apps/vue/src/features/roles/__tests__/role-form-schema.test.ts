import { describe, expect, it } from "vitest";

import {
  createRoleFormSchema,
  ROLE_NAME_MAX_LENGTH,
} from "../role-form-schema";

const translate = (key: string) => key;
const schema = createRoleFormSchema(translate, () => false);

interface RoleFormInput {
  code: string;
  name: string;
  description: string;
  sort: number;
  enabled: boolean;
}

function createInput(overrides: Partial<RoleFormInput> = {}): RoleFormInput {
  return {
    code: "ops_admin",
    name: "运营管理员",
    description: "",
    sort: 0,
    enabled: true,
    ...overrides,
  };
}

describe("createRoleFormSchema", () => {
  it("角色名 20 字符通过校验", () => {
    const result = schema.safeParse(
      createInput({ name: "名".repeat(ROLE_NAME_MAX_LENGTH) }),
    );

    expect(result.success).toBe(true);
  });

  it("角色名 21 字符（超出 NAME_MAX_LENGTH）报 nameInvalid", () => {
    const result = schema.safeParse(
      createInput({ name: "名".repeat(ROLE_NAME_MAX_LENGTH + 1) }),
    );

    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues[0]).toMatchObject({
        path: ["name"],
        message: "features.roles.form.nameInvalid",
      });
    }
  });

  it("非法 code 仅创建态拦截", () => {
    const createResult = schema.safeParse(createInput({ code: "非法 code" }));
    const editResult = createRoleFormSchema(translate, () => true).safeParse(
      createInput({ code: "非法 code" }),
    );

    expect(createResult.success).toBe(false);
    expect(editResult.success).toBe(true);
  });
});
