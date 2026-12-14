package cc.betteradmin;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import javax.crypto.SecretKey;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * B0 第 5 项 · 与 Nest 的令牌 / 密码互认（plan-java-svelte §5）。
 *
 * 方向 1（Nest 签发 → Java 验证）：夹具由 apps/nest 的真实 JwtService（@nestjs/jwt）与 bcrypt(cost 10)
 * 生成，提交在 test/resources/interop/nest-issued.json，本测试逐字段断言——只要它持续全绿，
 * 「Java 端与 Nest 令牌、密码哈希互认」的前提就持续成立。
 *
 * 载荷契约对照 apps/nest/src/auth/auth.service.ts signTokens()：
 * access = { sub, username, ver, type: 'access' }；refresh 额外多 { type: 'refresh', jti }；算法 HS256。
 */
class TokenInteropTest {

	private static final Path JAVA_ISSUED = Path.of("target", "interop-java-issued.json");

	private static String secret;
	private static String access;
	private static String refresh;
	private static String password;
	private static String hash;

	@BeforeAll
	static void loadFixture() throws IOException {
		try (InputStream in = TokenInteropTest.class.getResourceAsStream("/interop/nest-issued.json")) {
			var node = new com.fasterxml.jackson.databind.ObjectMapper().readTree(in);
			secret = node.get("secret").asText();
			access = node.get("access").asText();
			refresh = node.get("refresh").asText();
			password = node.get("password").asText();
			hash = node.get("hash").asText();
		}
	}

	private static SecretKey key() {
		return Keys.hmacShaKeyFor(secret.getBytes(StandardCharsets.UTF_8));
	}

	@Test
	void nestIssuedAccessTokenIsVerifiable() {
		Claims claims = Jwts.parser().verifyWith(key()).build()
				.parseSignedClaims(access).getPayload();
		assertEquals("user_b0_interop", claims.getSubject());
		assertEquals("interop", claims.get("username", String.class));
		assertEquals(0, claims.get("ver", Integer.class));
		assertEquals("access", claims.get("type", String.class));
	}

	@Test
	void nestIssuedRefreshTokenIsVerifiable() {
		Claims claims = Jwts.parser().verifyWith(key()).build()
				.parseSignedClaims(refresh).getPayload();
		assertEquals("refresh", claims.get("type", String.class));
		assertEquals("jti_b0_interop", claims.get("jti", String.class));
	}

	@Test
	void nestIssuedPasswordHashIsVerifiable() {
		assertTrue(new BCryptPasswordEncoder().matches(password, hash),
				"Java BCrypt 必须能校验 Nest（cost 10）生成的哈希");
	}

	@Test
	void javaIssuedClaimsSurviveRoundTrip() {
		// Java 签发（jjwt）→ 同库校验，并产出 target/interop-java-issued.json 供 Node 侧脚本做方向 2 验证
		var issuedAt = Date.from(Instant.now());
		String javaAccess = Jwts.builder()
				.subject("user_b0_interop")
				.claim("username", "interop")
				.claim("ver", 0)
				.claim("type", "access")
				.issuedAt(issuedAt)
				.expiration(Date.from(Instant.now().plusSeconds(900)))
				.signWith(key(), Jwts.SIG.HS256)
				.compact();
		String javaRefresh = Jwts.builder()
				.subject("user_b0_interop")
				.claim("username", "interop")
				.claim("ver", 0)
				.claim("type", "refresh")
				.claim("jti", "jti-" + UUID.randomUUID())
				.issuedAt(issuedAt)
				.expiration(Date.from(Instant.now().plusSeconds(7 * 24 * 3600)))
				.signWith(key(), Jwts.SIG.HS256)
				.compact();
		Claims parsed = Jwts.parser().verifyWith(key()).build()
				.parseSignedClaims(javaAccess).getPayload();
		assertEquals("access", parsed.get("type", String.class));

		var encoder = new BCryptPasswordEncoder();
		String javaHash = encoder.encode(password);
		assertTrue(encoder.matches(password, javaHash));
		assertNotEquals(javaHash, hash, "bcrypt 每次加盐应产生不同哈希");

		try {
			Files.writeString(JAVA_ISSUED, new com.fasterxml.jackson.databind.ObjectMapper()
					.writeValueAsString(java.util.Map.of(
							"secret", secret,
							"access", javaAccess,
							"refresh", javaRefresh,
							"password", password,
							"hash", javaHash)));
		} catch (IOException e) {
			throw new IllegalStateException("写入 Java 签发夹具失败", e);
		}
	}
}
