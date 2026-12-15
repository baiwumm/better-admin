package cc.betteradmin.common;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Set;

import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;

import cc.betteradmin.config.EnvConfig;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * 演示只读守卫——与 Nest 的 auth/guards/demo-readonly.guard.ts 同口径（契约 v1.10.0）：
 * DEMO_MODE=true 时默认拦截所有非 GET 请求，统一 403 { code: 'DEMO_READONLY' }；
 * 白名单（login / demo-login / refresh / logout，即 Nest 的 @DemoAllowed() 标注点）放行。
 * DEMO_MODE 关闭时整体放行。
 *
 * 过滤器在认证之前：未登录的写请求同样被拦为 DEMO_READONLY 而非 401，
 * 服务端权威、规则只在此一处维护。
 */

public class DemoModeFilter extends OncePerRequestFilter {

	/** @DemoAllowed() 白名单：auth 四个写操作（健康探针是 GET 不在拦截语义内） */
	private static final Set<String> DEMO_ALLOWED_PATHS = Set.of(
			"/auth/login", "/auth/demo-login", "/auth/refresh", "/auth/logout");

	private final EnvConfig env;

	public DemoModeFilter(EnvConfig env) {
		this.env = env;
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		if (!env.demoMode()) {
			chain.doFilter(request, response);
			return;
		}
		String method = request.getMethod().toUpperCase();
		// 只读与预检方法不在拦截语义内；路径需剥掉 context-path（/api）再比对白名单
		String path = request.getRequestURI().substring(request.getContextPath().length());
		boolean allowed = DEMO_ALLOWED_PATHS.contains(path)
				|| ("POST".equals(method)
						&& ("/notifications/read-all".equals(path) || path.matches("/notifications/[^/]+/read")));
		if (!List.of("GET", "HEAD", "OPTIONS").contains(method) && !allowed) {
			response.setStatus(403);
			response.setContentType(MediaType.APPLICATION_JSON_VALUE);
			response.setCharacterEncoding(StandardCharsets.UTF_8.name());
			response.getWriter().write("{\"code\":\"DEMO_READONLY\",\"message\":\"演示环境，禁止修改数据\"}");
			return;
		}
		chain.doFilter(request, response);
	}
}
