import type { NextRequest } from "next/server";

import { Permissions } from "@/lib/server/permissions";
import { requireAuthUser } from "@/lib/server/route-auth";
import {
  batchRemoveUsers,
  createUser,
  listUsers,
} from "@/lib/server/users-service";
import { jsonList, jsonOk, handleRouteError } from "@/lib/server/route-helpers";
import { ServerApiError } from "@/lib/server/http";
import { assertPasswordFormat } from "@/lib/server/password-policy";
import { EMAIL_PATTERN } from "@/lib/constants";
import {
  isEntryDate,
  isEnumValue,
  isStringArray,
  isStringInRange,
} from "@/lib/server/validation";

/**
 * /api/users 集合路由（契约 GET/POST /users、DELETE /users?ids=）：
 * - GET：SEARCH 位，分页列表；
 * - POST：ADD 位，创建（成功 200，非 201，与契约一致）；
 * - DELETE：BATCH_DELETE 位，批量软删（query ids 逗号分隔，全有全无）。
 */
export async function GET(request: NextRequest) {
  try {
    await requireAuthUser(request, Permissions.SEARCH);

    const { searchParams } = request.nextUrl;
    const result = await listUsers({
      page: Number(searchParams.get("page") ?? 1),
      pageSize: Number(searchParams.get("pageSize") ?? 10),
      search: searchParams.get("search") ?? undefined,
      status: searchParams.get("status") ?? undefined,
      sort: searchParams.get("sort") ?? undefined,
      order: searchParams.get("order") ?? undefined,
    });

    return jsonList(result.data, result.pagination);
  } catch (error) {
    return handleRouteError(error, { path: "/api/users", method: "GET" });
  }
}

export async function POST(request: NextRequest) {
  try {
    const operator = await requireAuthUser(request, Permissions.ADD);

    const body = (await request.json()) as {
      username?: string;
      email?: string;
      password?: string;
      displayName?: string;
      avatar?: string;
      status?: string;
      roleIds?: string[];
      deptId?: string | null;
      employeeNo?: string | null;
      entryDate?: string | null;
      employmentStatus?: string | null;
      gender?: "male" | "female" | null;
      postIds?: string[];
      mainPostId?: string | null;
    };

    // 契约 UserCreateRequest required [username, email, password, displayName]
    if (
      typeof body?.username !== "string" ||
      body.username.trim().length === 0 ||
      typeof body?.email !== "string" ||
      body.email.length === 0 ||
      typeof body?.password !== "string" ||
      typeof body?.displayName !== "string" ||
      body.displayName.trim().length === 0
    ) {
      throw new ServerApiError(400, "VALIDATION_ERROR", "请求参数无效");
    }

    // 对齐 nest @IsEmail（契约 UserCreateRequest email format）
    if (!EMAIL_PATTERN.test(body.email)) {
      throw new ServerApiError(400, "VALIDATION_ERROR", "邮箱格式不正确");
    }

    // 契约 v1.7.3：长度上限（对齐 nest CreateUserDto @MaxLength）
    if (
      body.username.trim().length > 50 ||
      body.displayName.trim().length > 50 ||
      body.email.length > 100
    ) {
      throw new ServerApiError(
        400,
        "VALIDATION_ERROR",
        "用户名/姓名最长 50 字符，邮箱最长 100 字符",
      );
    }

    // 契约 v1.8.0 密码策略格式项（对齐 nest @IsPolicyPassword）；含 username 的跨字段项在 createUser
    assertPasswordFormat(body.password);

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

    const user = await createUser(
      {
        username: body.username.trim(),
        email: body.email,
        password: body.password,
        displayName: body.displayName.trim(),
        avatar: body.avatar,
        status: body.status as "active" | "disabled" | undefined,
        roleIds: Array.isArray(body.roleIds) ? body.roleIds : undefined,
        deptId:
          typeof body.deptId === "string" && body.deptId.length > 0
            ? body.deptId
            : null,
        employeeNo: body.employeeNo === undefined ? undefined : body.employeeNo,
        entryDate:
          typeof body.entryDate === "string" && body.entryDate.length > 0
            ? body.entryDate
            : null,
        employmentStatus:
          body.employmentStatus === "employed" ||
          body.employmentStatus === "resigned"
            ? body.employmentStatus
            : null,
        gender:
          body.gender === "male" || body.gender === "female"
            ? body.gender
            : null,
        postIds: Array.isArray(body.postIds) ? body.postIds : undefined,
        mainPostId:
          typeof body.mainPostId === "string" && body.mainPostId.length > 0
            ? body.mainPostId
            : null,
      },
      operator.id,
    );

    return jsonOk(user);
  } catch (error) {
    return handleRouteError(error, { path: "/api/users", method: "POST" });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const operator = await requireAuthUser(request, Permissions.BATCH_DELETE);

    const idsParam = request.nextUrl.searchParams.get("ids") ?? "";
    const ids = idsParam
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    await batchRemoveUsers(ids, operator);

    return jsonOk(null);
  } catch (error) {
    return handleRouteError(error, { path: "/api/users", method: "DELETE" });
  }
}
