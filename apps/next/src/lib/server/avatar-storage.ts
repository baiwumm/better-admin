import "server-only";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import { ServerApiError } from "@/lib/server/http";

/** 允许上传的图片类型 → 存储扩展名 */
const AVATAR_MIME_EXT: Record<string, string> = {
  "image/webp": "webp",
  "image/png": "png",
  "image/jpeg": "jpg",
};

/** 头像大小上限（2MB，与契约一致） */
const AVATAR_MAX_SIZE = 2 * 1024 * 1024;

/** 按存储扩展名校验文件魔数，避免公开 bucket 被当作任意文件托管。 */
function hasValidMagic(buffer: Buffer, ext: string): boolean {
  if (ext === "png") {
    const signature = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    ]);

    return (
      buffer.length >= signature.length &&
      buffer.subarray(0, signature.length).equals(signature)
    );
  }
  if (ext === "jpg") {
    return (
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff
    );
  }
  if (ext === "webp") {
    return (
      buffer.length >= 12 &&
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP"
    );
  }

  return false;
}

/** 公开 bucket 名（由 nest 端 pnpm storage:init 幂等创建） */
const AVATAR_BUCKET = "avatars";

/**
 * Supabase Storage 头像存储服务（v1.5.0，与 nest/src/account/avatar-storage.service.ts
 * 一一对齐）。
 *
 * - 浏览器端不接触密钥：由服务端持 sb_secret 密钥中转上传（新 API key 体系）；
 * - 每用户固定一张头像：文件名 {userId}.{ext}，同名覆盖（upsert）；
 * - 返回 URL 带时间戳查询参数：同名覆盖后穿透 CDN / 浏览器缓存。
 */
let client: SupabaseClient | null = null;

function getClient(): SupabaseClient {
  if (client) return client;

  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;

  if (!url || !key) {
    // 与 Storage 写入失败同码：契约该端点 500 声明 AVATAR_UPLOAD_FAILED（GAP-REPORT §8.3）
    throw new ServerApiError(
      500,
      "AVATAR_UPLOAD_FAILED",
      "头像上传失败，请稍后重试",
    );
  }

  client = createClient(url, key, { auth: { persistSession: false } });

  return client;
}

/** 校验上传文件（类型白名单 + 大小上限），不符合抛业务错误码。 */
export function assertValidAvatarFile(file: {
  mimetype?: string;
  size?: number;
  buffer?: Buffer;
}): { ext: string } {
  const ext = file.mimetype ? AVATAR_MIME_EXT[file.mimetype] : undefined;

  if (!ext) {
    throw new ServerApiError(
      400,
      "AVATAR_FILE_INVALID",
      "头像文件类型不支持，仅支持 webp / png / jpeg",
    );
  }
  if (!file.size || file.size <= 0) {
    throw new ServerApiError(400, "AVATAR_FILE_INVALID", "头像文件为空");
  }
  if (file.size > AVATAR_MAX_SIZE) {
    throw new ServerApiError(
      413,
      "AVATAR_FILE_TOO_LARGE",
      "头像文件不能超过 2MB",
    );
  }
  if (file.buffer && !hasValidMagic(file.buffer, ext)) {
    throw new ServerApiError(
      400,
      "AVATAR_FILE_INVALID",
      "头像文件内容与类型不匹配",
    );
  }

  return { ext };
}

/**
 * 上传头像并返回公开访问 URL（带缓存穿透时间戳）。
 * Storage 写入失败抛 500 AVATAR_UPLOAD_FAILED。
 */
export async function uploadAvatar(
  userId: string,
  file: { buffer: Buffer; mimetype: string; size: number },
): Promise<string> {
  const { ext } = assertValidAvatarFile(file);
  const path = `${userId}.${ext}`;
  const { error } = await getClient()
    .storage.from(AVATAR_BUCKET)
    .upload(path, file.buffer, {
      contentType: file.mimetype,
      upsert: true,
    });

  if (error) {
    console.error("[avatar-storage] 上传失败:", error.message);
    throw new ServerApiError(
      500,
      "AVATAR_UPLOAD_FAILED",
      "头像上传失败，请稍后重试",
    );
  }

  const base = process.env.SUPABASE_URL;

  return `${base}/storage/v1/object/public/${AVATAR_BUCKET}/${path}?v=${Date.now()}`;
}

/** 从公开头像 URL 提取 Storage 对象路径；无法识别时返回 null。 */
export function avatarObjectPathFromUrl(url: string | null): string | null {
  if (!url) return null;
  const match = url.match(/\/storage\/v1\/object\/public\/[^/]+\/([^?]+)/);

  return match ? decodeURIComponent(match[1]) : null;
}

/**
 * 尽力删除 Storage 对象（删除头像用）。对象不存在或删除失败不抛错——
 * 删除头像的主语义是「置空 users.avatar」，孤儿对象仅记录日志，不阻断请求。
 */
export async function removeAvatarObject(objectPath: string): Promise<void> {
  try {
    const { error } = await getClient()
      .storage.from(AVATAR_BUCKET)
      .remove([objectPath]);

    if (error) {
      console.error(
        `[avatar-storage] 删除对象失败(${objectPath}):`,
        error.message,
      );
    }
  } catch (err) {
    console.error(`[avatar-storage] 删除对象异常(${objectPath}):`, err);
  }
}
