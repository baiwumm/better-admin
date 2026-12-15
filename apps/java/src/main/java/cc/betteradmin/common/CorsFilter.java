package cc.betteradmin.common;

import java.io.IOException;

import org.springframework.web.filter.OncePerRequestFilter;

import cc.betteradmin.config.EnvConfig;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * CORS 处理——对齐 Nest 的 Express cors 中间件语义（验收差异 1.1）：
 *
 * - 无 Origin 头：直接放行；
 * - 白名单来源：回显 Access-Control-Allow-Origin 与 Allow-Credentials: true；
 *   预检（OPTIONS + Access-Control-Request-Method）返回 204，回显请求的
 *   Access-Control-Request-Headers 并附 Allow-Methods，不进入后续过滤链；
 *   普通请求设头后继续；
 * - 非白名单来源：预检返回 204 且不带 Allow-Origin（不 403）；普通请求不带
 *   Allow-Origin 继续返回真实业务响应（不 403）。
 *
 * 作为最早的 servlet 级过滤器（先于安全头 / 演示守卫 / 限流 / 认证）注册，
 * 预检不会触发限流或演示只读拦截；同时移除 Spring Security 默认 CorsFilter，
 * 避免 DefaultCorsProcessor 对拒绝来源返回 403。
 */
public class CorsFilter extends OncePerRequestFilter {

	static final String ALLOWED_METHODS = "GET,POST,PUT,DELETE,PATCH,OPTIONS";

	private final EnvConfig env;

	public CorsFilter(EnvConfig env) {
		this.env = env;
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		String origin = request.getHeader("Origin");
		if (origin == null) {
			chain.doFilter(request, response);
			return;
		}
		boolean allowed = env.corsOrigins().contains(origin);
		boolean preflight = "OPTIONS".equalsIgnoreCase(request.getMethod())
				&& request.getHeader("Access-Control-Request-Method") != null;

		response.addHeader("Vary", "Origin");
		if (allowed) {
			response.setHeader("Access-Control-Allow-Origin", origin);
			response.setHeader("Access-Control-Allow-Credentials", "true");
			if (preflight) {
				response.setHeader("Access-Control-Allow-Methods", ALLOWED_METHODS);
				String requestHeaders = request.getHeader("Access-Control-Request-Headers");
				if (requestHeaders != null && !requestHeaders.isBlank()) {
					response.setHeader("Access-Control-Allow-Headers", requestHeaders);
				}
				response.setStatus(204);
				return;
			}
		} else if (preflight) {
			response.setStatus(204);
			return;
		}
		chain.doFilter(request, response);
	}
}
