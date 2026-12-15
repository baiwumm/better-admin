package cc.betteradmin.security;

import java.io.IOException;
import java.util.List;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import cc.betteradmin.auth.AuthService;
import cc.betteradmin.model.AuthUser;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * JWT 认证过滤器——对应 Nest 的 passport jwt 策略（auth/strategies/jwt.strategy.ts）：
 * 从 Authorization: Bearer 提取 access token，校验后从 users 表加载用户视图
 * （含角色与聚合权限位）挂到 SecurityContext；ver claim 与 token_version 不一致
 * / 用户不存在 / 停用 / 软删除 → 不挂认证，受保护路由由 401 入口点统一响应。
 *
 * 无 Authorization 头的请求直接放行给授权层（permitAll 路由不受影响）。
 */

public class JwtAuthFilter extends OncePerRequestFilter {

	private static final java.util.regex.Pattern BEARER = java.util.regex.Pattern.compile(
			"^Bearer\\s+(.+)$", java.util.regex.Pattern.CASE_INSENSITIVE);

	private final JwtService jwtService;
	private final AuthService authService;

	public JwtAuthFilter(JwtService jwtService, AuthService authService) {
		this.jwtService = jwtService;
		this.authService = authService;
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		String header = request.getHeader("Authorization");
		if (header != null) {
			var matcher = BEARER.matcher(header);
			if (matcher.matches()) {
				String token = matcher.group(1).trim();
				JwtClaims claims = jwtService.verifyAccessToken(token);
				if (claims != null && JwtService.isAccessToken(claims)) {
					AuthUser user = authService.loadUserWithPermissions(claims.subject(), claims.ver());
					if (user != null) {
						var authentication = new UsernamePasswordAuthenticationToken(user, null, List.of());
						SecurityContextHolder.getContext().setAuthentication(authentication);
					}
				}
			}
		}
		chain.doFilter(request, response);
	}
}
