package cc.betteradmin.security;

/**
 * 校验通过后的 JWT 载荷（HS256 手写实现，见 JwtService）。
 * 字段与 Nest 的 signTokens 载荷契约一致：sub / username / ver / type，refresh 多 jti。
 */
public record JwtClaims(
		String subject,
		String username,
		Integer ver,
		String type,
		String jti,
		Long iat,
		Long exp) {
}
