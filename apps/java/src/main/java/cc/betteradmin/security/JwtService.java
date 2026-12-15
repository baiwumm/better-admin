package cc.betteradmin.security;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;

import javax.crypto.Mac;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.stereotype.Component;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import cc.betteradmin.common.BusinessException;
import cc.betteradmin.common.Ids;
import cc.betteradmin.config.EnvConfig;

/**
 * JWT 签发与校验——与 Nest 的 auth.service.signTokens 同一套载荷契约：
 * HS256；access 载荷 { sub, username, ver, type: 'access' }；
 * refresh 额外携带 jti（仅保证令牌串唯一，服务端不消费）与 type: 'refresh'。
 *
 * 与 B0 固化的 TokenInteropTest 互为约束（夹具由 Nest 真实 JwtService 生成）。
 *
 * 为什么不直接用 jjwt：jjwt 0.13 在 signWith / parseSignedClaims 时强制校验
 * HS256 密钥 ≥ 256 位（即使 SecretKeySpec 直建也拦，抛 SignatureException），
 * 而 Nest 的 jsonwebtoken 与 Node crypto 对密钥长度无下限，契约测试环境就用
 * 21 字节的 `contract-suite-secret`。为与 Nest 真正做到任意长度密钥互认，
 * 这里用 JDK 自带 HmacSHA256 实现 HS256（RFC 2104 短密钥零填充与 Node 一致），
 * JSON 编解码用 Jackson。
 */
@Component
public class JwtService {

	private static final ObjectMapper MAPPER = new ObjectMapper();
	private static final Base64.Encoder B64_ENC = Base64.getUrlEncoder().withoutPadding();
	private static final Base64.Decoder B64_DEC = Base64.getUrlDecoder();
	private static final String HEADER_JSON = "{\"alg\":\"HS256\",\"typ\":\"JWT\"}";
	private static final String HEADER_B64 = B64_ENC.encodeToString(HEADER_JSON.getBytes(StandardCharsets.UTF_8));

	private final EnvConfig env;

	public JwtService(EnvConfig env) {
		this.env = env;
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
		try {
			long iat = Instant.now().getEpochSecond();
			long exp = iat + expires.getSeconds();
			Map<String, Object> payload = new LinkedHashMap<>();
			payload.put("sub", sub);
			payload.put("username", username);
			payload.put("ver", ver);
			payload.put("type", type);
			if (jti != null) {
				payload.put("jti", jti);
			}
			payload.put("iat", iat);
			payload.put("exp", exp);

			String signingInput = HEADER_B64 + "." + B64_ENC.encodeToString(MAPPER.writeValueAsBytes(payload));
			byte[] signature = hmacSha256(signingInput, secret);
			return signingInput + "." + B64_ENC.encodeToString(signature);
		} catch (Exception e) {
			throw new IllegalStateException("JWT 签发失败", e);
		}
	}

	/** 校验 access token 签名与有效期，返回载荷；任何解析失败返回 null。 */
	public JwtClaims verifyAccessToken(String token) {
		return verify(token, env.jwtSecret());
	}

	/** 校验 refresh token 签名与有效期（refresh 专用密钥），返回载荷；失败返回 null。 */
	public JwtClaims verifyRefreshToken(String token) {
		return verify(token, env.refreshSecret());
	}

	private JwtClaims verify(String token, String secret) {
		try {
			if (token == null) {
				return null;
			}
			String[] parts = token.split("\\.", -1);
			if (parts.length != 3) {
				return null;
			}
			JsonNode header = MAPPER.readTree(B64_DEC.decode(parts[0]));
			if (header == null || !"HS256".equals(header.path("alg").asText())) {
				return null;
			}
			byte[] expected = hmacSha256(parts[0] + "." + parts[1], secret);
			byte[] actual = B64_DEC.decode(parts[2]);
			if (!MessageDigest.isEqual(expected, actual)) {
				return null;
			}
			JsonNode payload = MAPPER.readTree(B64_DEC.decode(parts[1]));
			if (payload == null || !payload.isObject()) {
				return null;
			}
			long now = Instant.now().getEpochSecond();
			Long exp = payload.hasNonNull("exp") ? payload.get("exp").asLong() : null;
			// 与 jsonwebtoken 一致：exp <= 当前秒即过期
			if (exp != null && exp <= now) {
				return null;
			}
			Long iat = payload.hasNonNull("iat") ? payload.get("iat").asLong() : null;
			return new JwtClaims(
					text(payload, "sub"),
					text(payload, "username"),
					payload.hasNonNull("ver") ? payload.get("ver").asInt() : null,
					text(payload, "type"),
					text(payload, "jti"),
					iat,
					exp);
		} catch (Exception e) {
			return null;
		}
	}

	private static String text(JsonNode payload, String field) {
		JsonNode node = payload.get(field);
		return node == null || node.isNull() ? null : node.asText();
	}

	private static byte[] hmacSha256(String data, String secret) throws Exception {
		Mac mac = Mac.getInstance("HmacSHA256");
		// SecretKeySpec 接受任意长度密钥（短密钥由 HmacSHA256 按 RFC 2104 零填充，与 Node crypto 一致）
		SecretKey key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
		mac.init(key);
		return mac.doFinal(data.getBytes(StandardCharsets.US_ASCII));
	}

	/**
	 * 不验签解码 JWT exp（storeRefreshToken 语义：托管过期时间取自 JWT exp，
	 * 与真实有效期一致）。解析失败返回 null，调用方自行兜底。
	 */
	public Long decodeExp(String token) {
		try {
			String[] parts = token.split("\\.");
			if (parts.length < 2) {
				return null;
			}
			JsonNode payload = MAPPER.readTree(B64_DEC.decode(parts[1]));
			return payload != null && payload.hasNonNull("exp") ? payload.get("exp").asLong() : null;
		} catch (Exception e) {
			return null;
		}
	}

	/** 校验 access 载荷的 type claim：非 access 的令牌一律拒绝（Nest jwt.strategy 同口径）。 */
	public static boolean isAccessToken(JwtClaims claims) {
		String type = claims.type();
		return type == null || "access".equals(type);
	}
}
