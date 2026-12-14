package cc.betteradmin.security;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;

import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.stereotype.Component;

import cc.betteradmin.common.BusinessException;
import cc.betteradmin.common.Ids;
import cc.betteradmin.config.EnvConfig;
import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;

/**
 * JWT 签发与校验——与 Nest 的 auth.service.signTokens 同一套载荷契约：
 * HS256；access 载荷 { sub, username, ver, type: 'access' }；
 * refresh 额外携带 jti（仅保证令牌串唯一，服务端不消费）与 type: 'refresh'。
 *
 * 与 B0 固化的 TokenInteropTest 互为约束（夹具由 Nest 真实 JwtService 生成）。
 * 密钥用 SecretKeySpec 直建（不经过 jjwt 的 hmacShaKeyFor 长度检查）：
 * jsonwebtoken 对密钥长度无下限，共用数据库的部署可能配任意长度密钥，
 * Java 端保持同等的宽松度（javax.crypto.HmacSHA256 接受任意长度）。
 */
@Component
public class JwtService {

	private final EnvConfig env;

	public JwtService(EnvConfig env) {
		this.env = env;
	}

	private static SecretKey key(String secret) {
		return new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
	}

	/** 签发 access token（有效期 JWT_EXPIRES_IN，默认 1h）。 */
	public String signAccess(String sub, String username, int ver) {
		return sign(sub, username, ver, "access", null, env.jwtSecret(), env.jwtExpiresIn());
	}

	/** 签发 refresh token（有效期按 rememberMe 分档；refresh 专用密钥留空回退 JWT_SECRET）。 */
	public String signRefresh(String sub, String username, int ver, boolean rememberMe) {
		return sign(sub, username, ver, "refresh", Ids.nextId(), env.refreshSecret(),
				env.refreshExpiresIn(rememberMe));
	}

	/** 签发 refresh token，有效期显式指定（刷新轮换：继承原令牌剩余窗口，固定窗口非滑动续期）。 */
	public String signRefresh(String sub, String username, int ver, Duration remaining) {
		return sign(sub, username, ver, "refresh", Ids.nextId(), env.refreshSecret(), remaining);
	}

	private String sign(String sub, String username, int ver, String type, String jti, String secret, Duration expires) {
		Instant now = Instant.now();
		var builder = Jwts.builder()
				.subject(sub)
				.claim("username", username)
				.claim("ver", ver)
				.claim("type", type)
				.issuedAt(Date.from(now))
				.expiration(Date.from(now.plus(expires)))
				.signWith(key(secret), Jwts.SIG.HS256);
		if (jti != null) {
			builder.claim("jti", jti);
		}
		return builder.compact();
	}

	/** 校验 access token 签名与有效期，返回载荷；任何解析失败返回 null。 */
	public Claims verifyAccessToken(String token) {
		try {
			return Jwts.parser().verifyWith(key(env.jwtSecret())).build().parseSignedClaims(token).getPayload();
		} catch (Exception e) {
			return null;
		}
	}

	/** 校验 refresh token 签名与有效期（refresh 专用密钥），返回载荷；失败返回 null。 */
	public Claims verifyRefreshToken(String token) {
		try {
			return Jwts.parser().verifyWith(key(env.refreshSecret())).build().parseSignedClaims(token).getPayload();
		} catch (Exception e) {
			return null;
		}
	}

	/**
	 * 不验签解码 JWT exp（storeRefreshToken 语义：托管过期时间取自 JWT exp，
	 * 与真实有效期一致）。解析失败返回 null，调用方自行兜底。
	 * 载荷解析用正则提取 exp 数字，避免引入 JSON 依赖（jjwt 的 jackson 为 runtime 范围）。
	 */
	public Long decodeExp(String token) {
		try {
			String[] parts = token.split("\\.");
			if (parts.length < 2) {
				return null;
			}
			String payload = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8);
			var matcher = java.util.regex.Pattern.compile("\"exp\"\\s*:\\s*(\\d+)").matcher(payload);
			return matcher.find() ? Long.parseLong(matcher.group(1)) : null;
		} catch (Exception e) {
			return null;
		}
	}

	/** 校验 access 载荷的 type claim：非 access 的令牌一律拒绝（Nest jwt.strategy 同口径）。 */
	public static boolean isAccessToken(Claims claims) {
		String type = claims.get("type", String.class);
		return type == null || "access".equals(type);
	}
}
