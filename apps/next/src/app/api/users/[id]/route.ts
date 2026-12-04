import type { NextRequest } from "next/server";

import { Permissions } from "@/lib/server/permissions";
import { requireAuthUser } from "@/lib/server/route-auth";
import { findUser, removeUser, updateUser } from "@/lib/server/users-service";
import { ServerApiError } from "@/lib/server/http";
import { jsonOk, handleRouteError } from "@/lib/server/route-helpers";
import { EMAIL_PATTERN } from "@/lib/constants";
import {
  isEntryDate,
  isEnumValue,
  isStringArray,
  isStringInRange,
} from "@/lib/server/validation";

type RouteContext = { params: Promise<{ id: string }> };

/** GET /api/users/:id（SEARCH 位）— 用户详情。 */
export async function GET(request: NextRequest, context: RouteContext) {
  try {
    await requireAuthUser(request, Permissions.SEARCH);

    const { id } = await context.params;

    return jsonOk(await findUser(id));
  } catch (error) {
    return handleRouteError(error, { path: "/api/users/:id", method: "GET" });
  }
}

/** PUT /api/users/:id（EDIT 位）— 更新（停用走目标保护校验）。 */
export async function PUT(request: NextRequest, context: RouteContext) {
  try {
    const operator = await requireAuthUser(request, Permissions.EDIT);

    const { id } = await context.params;

    let body: Record<string, unknown>;

    try {
      body = await request.json();
    } catch {
      throw new ServerApiError(400, "VALIDATION_ERROR", "请求体不是合法 JSON");
    }

    // 对齐 nest @IsOptional + @IsEmail：email 有传（含空串）须为合法邮箱
    if (typeof body.email === "string" && !EMAIL_PATTERN.test(body.email)) {
      throw new ServerApiError(400, "VALIDATION_ERROR", "邮箱格式不正确");
    }

    // 契约 v1.7.3：长度约束（对齐 nest UpdateUserDto @Size/@MaxLength）
    if (
      typeof body.displayName === "string" &&
      (body.displayName.trim().length < 1 ||
        body.displayName.trim().length > 50)
    ) {
      throw new ServerApiError(400, "VALIDATION_ERROR", "姓名长度为 1-50 字符");
    }
    if (typeof body.email === "string" && body.email.length > 100) {
      throw new ServerApiError(400, "VALIDATION_ERROR", "邮箱最长 100 字符");
    }
    if (body.roleIds != null && !isStringArray(body.roleIds)) {
      throw new ServerApiError(
        400,
        "VALIDATION_ERROR",
        "roleIds 必须为字符串数组",
      );
    }
    if (body.postIds != null && !isStringArray(body.postIds)) {
      throw new ServerApiError(
        400,
        "VALIDATION_ERROR",
        "postIds 必须为字符串数组",
      );
    }
    if (body.entryDate != null && !isEntryDate(body.entryDate)) {
      throw new ServerApiError(
        400,
        "VALIDATION_ERROR",
        "entryDate 必须为 YYYY-MM-DD 格式",
      );
    }
    if (body.avatar != null && typeof body.avatar !== "string") {
      throw new ServerApiError(400, "VALIDATION_ERROR", "avatar 必须为字符串");
    }
    if (
      body.status !== undefined &&
      !isEnumValue(body.status, ["active", "disabled"])
    ) {
      throw new ServerApiError(
        400,
        "VALIDATION_ERROR",
        "status 必须为 active 或 disabled",
      );
    }
    if (body.employeeNo != null && !isStringInRange(body.employeeNo, 0, 50)) {
      throw new ServerApiError(
        400,
        "VALIDATION_ERROR",
        "employeeNo 不能超过 50 个字符",
      );
    }
    if (
      body.gender !== undefined &&
      body.gender !== null &&
      !isEnumValue(body.gender, ["male", "female"])
    ) {
      throw new ServerApiError(
        400,
        "VALIDATION_ERROR",
        "gender 必须为 male、female 或 null",
      );
    }

    const user = await updateUser(
      id,
      {
        email: typeof body.email === "string" ? body.email : undefined,
        displayName:
          typeof body.displayName === "string"
            ? body.displayName.trim()
            : undefined,
        avatar:
          body.avatar === undefined
            ? undefined
            : typeof body.avatar === "string" || body.avatar === null
              ? (body.avatar as string | null)
              : undefined,
        status: body.status as "active" | "disabled" | undefined,
        roleIds: Array.isArray(body.roleIds)
          ? (body.roleIds as string[])
          : undefined,
        // 组织中心关联（契约 v1.6.0）：undefined = 不修改；null = 清空
        deptId:
          body.deptId === undefined
            ? undefined
            : typeof body.deptId === "string" && body.deptId.length > 0
              ? body.deptId
              : null,
        employeeNo: body.employeeNo === undefined ? undefined : body.employeeNo,
        entryDate:
          body.entryDate === undefined
            ? undefined
            : typeof body.entryDate === "string" && body.entryDate.length > 0
              ? body.entryDate
              : null,
        employmentStatus:
          body.employmentStatus === "employed" ||
          body.employmentStatus === "resigned"
            ? body.employmentStatus
            : undefined,
        gender: body.gender as "male" | "female" | null | undefined,
        postIds: Array.isArray(body.postIds)
          ? (body.postIds as string[])
          : undefined,
        mainPostId:
          body.mainPostId === undefined
            ? undefined
            : typeof body.mainPostId === "string" && body.mainPostId.length > 0
              ? body.mainPostId
              : null,
      },
      operator,
    );

    return jsonOk(user);
  } catch (error) {
    return handleRouteError(error, { path: "/api/users/:id", method: "PUT" });
  }
}

/** DELETE /api/users/:id（DELETE 位）— 软删（保护校验 + 清理关联与会话）。 */
export async function DELETE(request: NextRequest, context: RouteContext) {
  try {
    const operator = await requireAuthUser(request, Permissions.DELETE);

    const { id } = await context.params;

    await removeUser(id, operator);

    return jsonOk(null);
  } catch (error) {
    return handleRouteError(error, {
      path: "/api/users/:id",
      method: "DELETE",
    });
  }
}
