import type { NextRequest } from "next/server";

import { requireAuthUser } from "@/lib/server/route-auth";
import { listNotifications } from "@/lib/server/notifications-service";
import { jsonList, handleRouteError } from "@/lib/server/route-helpers";
import { ServerApiError } from "@/lib/server/http";
import { isEnumValue } from "@/lib/server/validation";

/** GET /api/notifications — 通知列表（铃铛面板；仅登录态，无权限位）。 */
export async function GET(request: NextRequest) {
  try {
    const user = await requireAuthUser(request);

    const { searchParams } = request.nextUrl;
    const unreadOnly = searchParams.get("unreadOnly") ?? undefined;

    if (
      unreadOnly !== undefined &&
      !isEnumValue(unreadOnly, ["true", "false"])
    ) {
      throw new ServerApiError(
        400,
        "VALIDATION_ERROR",
        "unreadOnly 必须为 true 或 false",
      );
    }

    const result = await listNotifications(user.id, {
      page: Number(searchParams.get("page") ?? 1),
      pageSize: Number(searchParams.get("pageSize") ?? 10),
      unreadOnly: unreadOnly === "true",
    });

    return jsonList(result.data, result.pagination);
  } catch (error) {
    return handleRouteError(error, {
      path: "/api/notifications",
      method: "GET",
    });
  }
}
