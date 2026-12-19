package cc.betteradmin.config;

import org.springframework.core.env.Environment;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

import jakarta.annotation.PostConstruct;

/**
 * 环境变量校验与归一化——密钥与令牌有效期的唯一取值源。
 *
 * 与 Nest 的 apps/nest/src/config/env.ts 同口径：
 * - readEnv 把空串 / 纯空白归一为「未设置」（.env.example 里 JWT_REFRESH_SECRET= 是空值写法）；
 * - JWT_SECRET / DATABASE_URL fail-fast，缺失即拒绝启动（禁止仓库内明文兜底）；
 * - JWT_REFRESH_SECRET 未设置时回退 JWT_SECRET；
 * - 有效期默认值只在本文件留一份（1h / 30d / 1d）。
 */
@Component
public class EnvConfig {

	/** JWT 密钥最小强度：HS256 的密钥长度不应低于哈希输出长度（32 字节 / 256 位） */
	private static final int MIN_SECRET_BYTES = 32;

	/** access token 默认有效期（与 .env.example 与 Nest 实际生效值一致） */
	public static final Duration DEFAULT_JWT_EXPIRES_IN = Duration.ofHours(1);
	/** refresh token「记住我」档默认有效期 */
	public static final Duration DEFAULT_REFRESH_EXPIRES_IN = Duration.ofDays(30);
	/** refresh token 非记住我档默认有效期 */
	public static final Duration DEFAULT_REFRESH_EXPIRES_IN_SHORT = Duration.ofDays(1);

	private final Environment env;

	public EnvConfig(Environment env) {
		this.env = env;
	}

	/** 读取环境变量并把空串 / 纯空白归一为「未设置」。 */
	private String readEnv(String name) {
		String raw = env.getProperty(name);
		if (raw == null) {
			return null;
		}
		String trimmed = raw.trim();
		return trimmed.isEmpty() ? null : trimmed;
	}

	/** 原始读取（不归一），供 NODE_ENV 这类无需空值语义的键使用。 */
	public String envRaw(String name) {
		return env.getProperty(name);
	}

	/** 启动期校验：缺失关键变量时显式抛出，与 Nest 的 loadConfig() 同语义。 */
	@PostConstruct
	void validateOnStartup() {
		List<String> missing = new ArrayList<>();
		if (readEnv("DATABASE_URL") == null) {
			missing.add("DATABASE_URL");
		}
		if (readEnv("JWT_SECRET") == null) {
			missing.add("JWT_SECRET");
		}
		if (!missing.isEmpty()) {
			throw new IllegalStateException(
					"[config] 环境变量 " + String.join("、", missing) + " 未设置或为空，无法启动（请配置数据库连接串与强随机密钥）");
		}
		assertSecretStrength("JWT_SECRET", readEnv("JWT_SECRET"));
		String refresh = readEnv("JWT_REFRESH_SECRET");
		if (refresh != null) {
			assertSecretStrength("JWT_REFRESH_SECRET", refresh);
		}
	}

	/**
	 * 密钥强度校验：UTF-8 字节数小于 32 即拒绝（与 Nest env.ts 同口径）。
	 * 只校验长度，不改变密钥内容。
	 */
	private static String assertSecretStrength(String name, String secret) {
		int bytes = secret == null ? 0 : secret.getBytes(StandardCharsets.UTF_8).length;
		if (bytes < MIN_SECRET_BYTES) {
			throw new IllegalStateException(
					"[config] 环境变量 " + name + " 强度不足：当前 " + bytes + " 字节，HS256 要求至少 "
							+ MIN_SECRET_BYTES + " 字节（UTF-8）。请配置至少 32 字节的强随机密钥");
		}
		return secret;
	}

	public String databaseUrl() {
		return readEnv("DATABASE_URL");
	}

	/** JWT_SECRET：无兜底值，缺失或为空即抛错。 */
	public String jwtSecret() {
		String secret = readEnv("JWT_SECRET");
		if (secret == null) {
			throw new IllegalStateException("[config] 环境变量 JWT_SECRET 未设置或为空，无法签发/校验令牌");
		}
		return assertSecretStrength("JWT_SECRET", secret);
	}

	/** access token 有效期。 */
	public Duration jwtExpiresIn() {
		return parseDuration(readEnv("JWT_EXPIRES_IN"), DEFAULT_JWT_EXPIRES_IN);
	}

	/** refresh token 专用密钥；未显式配置时回退 JWT_SECRET。 */
	public String refreshSecret() {
		String refresh = readEnv("JWT_REFRESH_SECRET");
		return refresh != null ? assertSecretStrength("JWT_REFRESH_SECRET", refresh) : jwtSecret();
	}

	/** refresh token 有效期，按「记住我」分长/短两档。 */
	public Duration refreshExpiresIn(boolean rememberMe) {
		return parseDuration(
				readEnv(rememberMe ? "REFRESH_EXPIRES_IN" : "REFRESH_EXPIRES_IN_SHORT"),
				rememberMe ? DEFAULT_REFRESH_EXPIRES_IN : DEFAULT_REFRESH_EXPIRES_IN_SHORT);
	}

	/**
	 * 解析 Nest 风格的有效期（"1h" / "30d" / "15m" / 纯秒数数字）。
	 * 兼容 m / h / d 后缀；未知格式回退默认值（Nest 交给 jsonwebtoken 解析，
	 * 非法值会在签发时报错，这里统一宽松解析避免启动即崩）。
	 */
	public static Duration parseDuration(String raw, Duration fallback) {
		if (raw == null || raw.isBlank()) {
			return fallback;
		}
		String v = raw.trim().toLowerCase();
		try {
			if (v.matches("\\d+")) {
				return Duration.ofSeconds(Long.parseLong(v));
			}
			if (v.matches("\\d+s")) {
				return Duration.ofSeconds(Long.parseLong(v.substring(0, v.length() - 1)));
			}
			if (v.matches("\\d+m")) {
				return Duration.ofMinutes(Long.parseLong(v.substring(0, v.length() - 1)));
			}
			if (v.matches("\\d+h")) {
				return Duration.ofHours(Long.parseLong(v.substring(0, v.length() - 1)));
			}
			if (v.matches("\\d+d")) {
				return Duration.ofDays(Long.parseLong(v.substring(0, v.length() - 1)));
			}
		} catch (NumberFormatException ignored) {
			// 落入 fallback
		}
		return fallback;
	}

	/** 演示模式开关（缺省 false，本地开发无感；与 demo-readonly.guard 的 isDemoMode 同口径）。 */
	public boolean demoMode() {
		return "true".equals(readEnv("DEMO_MODE"));
	}

	/** auth 接口限流开关（缺省 true；e2e / 契约主实例关闭，避免登录类用例被自身限流打断）。 */
	public boolean throttleEnabled() {
		return !"false".equals(readEnv("THROTTLE_ENABLED"));
	}

	/** API 访问日志开关（缺省 true）。 */
	public boolean logApiEnabled() {
		return !"false".equals(readEnv("LOG_API_ENABLED"));
	}

	/** API 日志 GET 降噪开关（演示环境只读请求量大，非 GET 照记）。 */
	public boolean logApiSkipGet() {
		return "true".equals(readEnv("LOG_API_SKIP_GET"));
	}

	/** 错误日志落库开关（缺省 true）。 */
	public boolean logErrorEnabled() {
		return !"false".equals(readEnv("LOG_ERROR_ENABLED"));
	}

	/**
	 * CORS 白名单：CORS_ORIGINS 覆盖时整体替换，缺省用 Nest main.ts 的内置清单。
	 * 注意与 Nest 一致：一旦设置就整体替换内置白名单（launch-runbook 的上线口径）。
	 */
	public List<String> corsOrigins() {
		String raw = readEnv("CORS_ORIGINS");
		if (raw != null) {
			return Arrays.stream(raw.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList();
		}
		return List.of(
				"http://localhost:5173",
				"http://localhost:5174",
				"http://localhost:5175",
				"http://localhost:4173",
				"http://localhost:4174",
				"http://localhost:4175",
				"http://localhost:3000",
				"http://localhost:3001",
				"http://localhost:3100",
				"https://react.better-admin.cc",
				"https://vue.better-admin.cc",
				"https://svelte.better-admin.cc");
	}
}
