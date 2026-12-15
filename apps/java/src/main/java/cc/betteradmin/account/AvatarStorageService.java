package cc.betteradmin.account;

import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import cc.betteradmin.common.BusinessException;
import cc.betteradmin.config.EnvConfig;

/**
 * Supabase Storage 头像存储服务——与 Nest 的 account/avatar-storage.service.ts 对齐：
 *
 * - 浏览器端不接触密钥：后端持 sb_secret_ 密钥中转上传；
 * - 新 API key 体系（sb_secret_ / sb_publishable_ 前缀）只走 apikey 请求头，
 *   不发 Authorization Bearer（会被当 JWT 拒绝，见 AGENTS §5 与 launch-runbook §1）；
 * - 每用户固定一张头像：{userId}.{ext} 同名覆盖（x-upsert: true）；
 * - 返回 URL 带时间戳查询参数穿透 CDN / 浏览器缓存；
 * - 缺凭据或 Storage 写入失败统一 500 AVATAR_UPLOAD_FAILED（契约声明的失败语义）。
 *
 * 用 JDK 自带 HttpClient 实现（不引入 supabase-java 等新依赖，AGENTS §18 第 10 条）。
 */
@Component
public class AvatarStorageService {

	private static final Logger log = LoggerFactory.getLogger(AvatarStorageService.class);

	/** 允许上传的图片类型 → 存储扩展名 */
	private static final java.util.Map<String, String> AVATAR_MIME_EXT = java.util.Map.of(
			"image/webp", "webp",
			"image/png", "png",
			"image/jpeg", "jpg");

	/** 头像大小上限（2MB，与契约一致） */
	public static final long AVATAR_MAX_SIZE = 2L * 1024 * 1024;

	private static final String AVATAR_BUCKET = "avatars";
	private static final Pattern OBJECT_PATH = Pattern.compile("/storage/v1/object/public/[^/]+/([^?]+)");

	private final EnvConfig env;
	private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).build();

	public AvatarStorageService(EnvConfig env) {
		this.env = env;
	}

	private String supabaseUrl() {
		return trimToNull(env.envRaw("SUPABASE_URL"));
	}

	private String supabaseKey() {
		return trimToNull(env.envRaw("SUPABASE_SECRET_KEY"));
	}

	private static String trimToNull(String raw) {
		if (raw == null) {
			return null;
		}
		String trimmed = raw.trim();
		return trimmed.isEmpty() ? null : trimmed;
	}

	private static boolean isNewApiKey(String key) {
		return key.startsWith("sb_secret_") || key.startsWith("sb_publishable_");
	}

	/** Storage 写入失败 / 缺凭据：契约该端点 500 声明的 AVATAR_UPLOAD_FAILED。 */
	private static BusinessException uploadFailed() {
		return new BusinessException(500, "AVATAR_UPLOAD_FAILED", "头像上传失败，请稍后重试");
	}

	private static void requireCredentials(String url, String key) {
		if (url == null || key == null) {
			throw uploadFailed();
		}
	}

	/** 给请求加鉴权头：apikey 恒带；新 API key 不加 Bearer。 */
	private static HttpRequest.Builder authHeaders(HttpRequest.Builder builder, String key) {
		builder.header("apikey", key);
		if (!isNewApiKey(key)) {
			builder.header("Authorization", "Bearer " + key);
		}
		return builder;
	}

	/** 按存储扩展名校验文件魔数，避免公开 bucket 被当作任意文件托管。 */
	private static boolean hasValidMagic(byte[] buffer, String ext) {
		if (buffer == null) {
			return false;
		}
		if ("png".equals(ext)) {
			byte[] signature = {(byte) 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a};
			if (buffer.length < signature.length) {
				return false;
			}
			for (int i = 0; i < signature.length; i++) {
				if (buffer[i] != signature[i]) {
					return false;
				}
			}
			return true;
		}
		if ("jpg".equals(ext)) {
			return buffer.length >= 3 && (buffer[0] & 0xFF) == 0xFF && (buffer[1] & 0xFF) == 0xD8
					&& (buffer[2] & 0xFF) == 0xFF;
		}
		if ("webp".equals(ext)) {
			if (buffer.length < 12) {
				return false;
			}
			return "RIFF".equals(new String(buffer, 0, 4, StandardCharsets.US_ASCII))
					&& "WEBP".equals(new String(buffer, 8, 4, StandardCharsets.US_ASCII));
		}
		return false;
	}

	/** 校验上传文件（类型白名单 + 大小上限 + 魔数），不符合抛业务错误码；返回扩展名。 */
	public String assertValidFile(String mimetype, long size, byte[] buffer) {
		String ext = mimetype == null ? null : AVATAR_MIME_EXT.get(mimetype);
		if (ext == null) {
			throw new BusinessException(400, "AVATAR_FILE_INVALID", "头像文件类型不支持，仅支持 webp / png / jpeg");
		}
		if (size <= 0) {
			throw new BusinessException(400, "AVATAR_FILE_INVALID", "头像文件为空");
		}
		if (size > AVATAR_MAX_SIZE) {
			throw new BusinessException(413, "AVATAR_FILE_TOO_LARGE", "头像文件不能超过 2MB");
		}
		if (!hasValidMagic(buffer, ext)) {
			throw new BusinessException(400, "AVATAR_FILE_INVALID", "头像文件内容与类型不匹配");
		}
		return ext;
	}

	/**
	 * 上传头像并返回公开访问 URL（带缓存穿透时间戳）。
	 * POST {SUPABASE_URL}/storage/v1/object/avatars/{userId}.{ext}，x-upsert: true 同名覆盖。
	 */
	public String upload(String userId, String mimetype, long size, byte[] buffer) {
		String ext = assertValidFile(mimetype, size, buffer);
		String url = supabaseUrl();
		String key = supabaseKey();
		requireCredentials(url, key);
		String path = userId + "." + ext;
		try {
			HttpRequest request = authHeaders(HttpRequest.newBuilder()
					.uri(URI.create(url + "/storage/v1/object/" + AVATAR_BUCKET + "/" + path))
					.timeout(Duration.ofSeconds(30))
					.header("content-type", mimetype)
					.header("cache-control", "max-age=3600")
					.header("x-upsert", "true"), key)
					.POST(HttpRequest.BodyPublishers.ofByteArray(buffer))
					.build();
			HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
			if (response.statusCode() < 200 || response.statusCode() >= 300) {
				log.warn("[avatar-storage] 上传失败 status={}", response.statusCode());
				throw uploadFailed();
			}
		} catch (BusinessException e) {
			throw e;
		} catch (Exception e) {
			log.warn("[avatar-storage] 上传异常: {}", e.getMessage());
			throw uploadFailed();
		}
		return url + "/storage/v1/object/public/" + AVATAR_BUCKET + "/" + path + "?v=" + System.currentTimeMillis();
	}

	/** 从公开头像 URL 提取 Storage 对象路径；无法识别时返回 null。 */
	public String objectPathFromUrl(String url) {
		if (url == null || url.isEmpty()) {
			return null;
		}
		Matcher matcher = OBJECT_PATH.matcher(url);
		if (!matcher.find()) {
			return null;
		}
		try {
			return java.net.URLDecoder.decode(matcher.group(1), StandardCharsets.UTF_8);
		} catch (Exception e) {
			return matcher.group(1);
		}
	}

	/**
	 * 尽力删除 Storage 对象（删除/替换头像用）。缺凭据、对象不存在或删除失败均不抛错——
	 * 主语义是「置空 users.avatar」，孤儿对象仅记录日志，不阻断请求。
	 */
	public void removeObject(String objectPath) {
		try {
			String url = supabaseUrl();
			String key = supabaseKey();
			if (url == null || key == null) {
				return;
			}
			String body = "{\"prefixes\":[\"" + objectPath.replace("\\", "\\\\").replace("\"", "\\\"") + "\"]}";
			HttpRequest request = authHeaders(HttpRequest.newBuilder()
					.uri(URI.create(url + "/storage/v1/object/" + AVATAR_BUCKET))
					.timeout(Duration.ofSeconds(15))
					.header("content-type", "application/json"), key)
					.method("DELETE", HttpRequest.BodyPublishers.ofString(body, StandardCharsets.UTF_8))
					.build();
			HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
			if (response.statusCode() < 200 || response.statusCode() >= 300) {
				log.warn("[avatar-storage] 删除对象失败({}): status={}", objectPath, response.statusCode());
			}
		} catch (Exception e) {
			log.warn("[avatar-storage] 删除对象异常({}): {}", objectPath, e.getMessage());
		}
	}
}
