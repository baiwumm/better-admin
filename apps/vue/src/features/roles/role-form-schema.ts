import * as z from "zod";

import { DICT_TYPE_CODE_PATTERN } from "@/lib/constants";

/**
 * 角色表单的字段长度上限：与 Nest RoleCreateDto `@MaxLength(20)`（name）、
 * `@MaxLength(50)`（code）、`@MaxLength(200)`（description）及 React 端一致。
 */
export const ROLE_CODE_MAX_LENGTH = 50;
export const ROLE_NAME_MAX_LENGTH = 20;
export const ROLE_DESCRIPTION_MAX_LENGTH = 200;

type Translate = (key: string) => string;

/**
 * 角色表单校验 schema（抽出为纯函数便于单测）。
 *
 * 校验消息用函数延迟求值：语言切换后错误文案跟随当前 locale；
 * code 仅创建时校验（编辑态锁定不可改，运行时读取 isEdit）。
 */
export function createRoleFormSchema(t: Translate, isEdit: () => boolean) {
  return z
    .object({
      code: z.string().trim(),
      name: z
        .string()
        .trim()
        .min(1, { error: () => t("features.roles.form.nameInvalid") })
        .max(ROLE_NAME_MAX_LENGTH, {
          error: () => t("features.roles.form.nameInvalid"),
        }),
      description: z
        .string()
        .trim()
        .max(ROLE_DESCRIPTION_MAX_LENGTH, {
          error: () => t("features.roles.form.descriptionInvalid"),
        }),
      sort: z.number(),
      enabled: z.boolean(),
    })
    .superRefine((data, ctx) => {
      if (!isEdit() && !DICT_TYPE_CODE_PATTERN.test(data.code)) {
        ctx.addIssue({
          code: "custom",
          path: ["code"],
          message: t("features.roles.form.codeFormat"),
        });
      }
    });
}

export type RoleFormSchema = z.output<ReturnType<typeof createRoleFormSchema>>;
