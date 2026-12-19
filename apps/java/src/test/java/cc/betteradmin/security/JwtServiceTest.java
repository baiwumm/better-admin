package cc.betteradmin.security;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.io.InputStream;
import java.time.Duration;
import java.util.Base64;

import org.junit.jupiter.api.Test;
import org.springframework.mock.env.MockEnvironment;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import cc.betteradmin.config.EnvConfig;

/**
 * JwtService 手写 HS256 实现的契约测试：
 * - HS256 密钥强度下限 32 字节（与 Nest env.ts 同口径），短密钥启动即拒绝；
 * - 运行时实现能直接校验 Nest 真实签发夹具（方向 1 的运行时版本）；
 * - 篡改、错密钥、过期一律拒绝。
 */
class JwtServiceTest {

	private static final String STRONG_SECRET = "contract-suite-secret-0123456789abcdef";

	private static JwtService service(String secret) {
		MockEnvironment env = new MockEnvironment()
				.withProperty("JWT_SECRET", secret)
				.withProperty("JWT_EXPIRES_IN", "1h")
				.withProperty("REFRESH_EXPIRES_IN", "30d")
				.withProperty("REFRESH_EXPIRES_IN_SHORT", "1d");
		return new JwtService(new EnvConfig(env));
	}

	@Test
	void signsAndVerifiesWithStrongSecret() {
		JwtService jwt = service(STRONG_SECRET);
		String access = jwt.signAccess("user_1", "admin", 3);
		JwtClaims claims = jwt.verifyAccessToken(access);
		assertNotNull(claims);
		assertEquals("user_1", claims.subject());
		assertEquals("admin", claims.username());
		assertEquals(3, claims.ver());
		assertEquals("access", claims.type());
		assertNull(claims.jti());
		assertTrue(JwtService.isAccessToken(claims));
		assertTrue(claims.exp() > claims.iat());
		assertEquals(claims.exp(), jwt.decodeExp(access));

		String refresh = jwt.signRefresh("user_1", "admin", 3, true);
		JwtClaims refreshClaims = jwt.verifyRefreshToken(refresh);
		assertNotNull(refreshClaims);
		assertEquals("refresh", refreshClaims.type());
		assertNotNull(refreshClaims.jti());
		assertTrue(!JwtService.isAccessToken(refreshClaims));
		// access 与 refresh 同密钥时类型互认由调用方判断；refresh 专用密钥时跨验应失败
		assertNull(service("other-secret-0123456789abcdef-extra").verifyAccessToken(access));
	}

	@Test
	void rejectsSecretShorterThan32Bytes() {
		JwtService jwt = service("contract-suite-secret");
		assertThrows(IllegalStateException.class, () -> jwt.signAccess("user_1", "admin", 0));
	}

	@Test
	void verifiesNestIssuedFixtureWithRuntimeImplementation() throws Exception {
		try (InputStream in = getClass().getResourceAsStream("/interop/nest-issued.json")) {
			JsonNode node = new ObjectMapper().readTree(in);
			JwtService jwt = service(node.get("secret").asText());
			JwtClaims access = jwt.verifyAccessToken(node.get("access").asText());
			assertNotNull(access);
			assertEquals("user_b0_interop", access.subject());
			assertEquals("interop", access.username());
			assertEquals(0, access.ver());
			assertEquals("access", access.type());
			JwtClaims refresh = jwt.verifyRefreshToken(node.get("refresh").asText());
			assertNotNull(refresh);
			assertEquals("refresh", refresh.type());
			assertEquals("jti_b0_interop", refresh.jti());
		}
	}

	@Test
	void rejectsTamperedExpiredOrMalformedTokens() {
		JwtService jwt = service(STRONG_SECRET);
		String access = jwt.signAccess("user_1", "admin", 0);
		String[] parts = access.split("\\.");
		String tamperedPayload = Base64.getUrlEncoder().withoutPadding()
				.encodeToString((new String(Base64.getUrlDecoder().decode(parts[1])) .replace("admin", "root"))
						.getBytes());
		assertNull(jwt.verifyAccessToken(parts[0] + "." + tamperedPayload + "." + parts[2]));
		assertNull(jwt.verifyAccessToken(access + "x"));
		assertNull(jwt.verifyAccessToken("not-a-jwt"));
		assertNull(jwt.verifyAccessToken(null));

		String expired = jwt.signRefresh("user_1", "admin", 0, Duration.ofSeconds(-10));
		assertNull(jwt.verifyRefreshToken(expired));
	}
}
