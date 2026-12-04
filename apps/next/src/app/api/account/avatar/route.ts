import type { NextRequest } from "next/server";

import { requireAuthUser } from "@/lib/server/route-auth";
import {
  deleteAccountAvatar,
  updateAccountAvatar,
} from "@/lib/server/account-service";
import { ServerApiError } from "@/lib/server/http";
import { assertValidAvatarFile } from "@/lib/server/avatar-storage";
import { jsonOk, handleRouteError } from "@/lib/server/route-helpers";

/**
 * /api/account/avatar（契约）：
 * - POST（multipart，字段名 file）：服务端中转上传 Supabase Storage
 *   （webp/png/jpeg、≤2MB），返回 { avatar }（带缓存穿透时间戳）；
 * - DELETE：置空 users.avatar 并尽力清理 Storage 对象，返回最新 Profile。
 */
export async function POST(request: NextRequest) {
  try {
    const user = await requireAuthUser(request);

    const form = await request.formData();
    const file = form.get("file");

    if (!(file instanceof File)) {
      // 对齐 nest：缺 file 字段 → 400 AVATAR_FILE_INVALID（非 500）
      throw new ServerApiError(400, "AVATAR_FILE_INVALID", "未提供头像文件");
    }

    // 先校验元数据，避免超大文件先被完整读入内存。
    assertValidAvatarFile({ mimetype: file.type, size: file.size });
    const buffer = Buffer.from(await file.arrayBuffer());
    const result = await updateAccountAvatar(user.id, {
      buffer,
      mimetype: file.type,
      size: file.size,
    });

    return jsonOk(result);
  } catch (error) {
    return handleRouteError(error, {
      path: "/api/account/avatar",
      method: "POST",
    });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await requireAuthUser(request);

    return jsonOk(await deleteAccountAvatar(user.id));
  } catch (error) {
    return handleRouteError(error, {
      path: "/api/account/avatar",
      method: "DELETE",
    });
  }
}
