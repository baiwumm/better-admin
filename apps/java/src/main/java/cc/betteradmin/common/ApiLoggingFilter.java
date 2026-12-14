package cc.betteradmin.common;

import java.io.IOException;

import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import cc.betteradmin.logs.LogsWriter;
import cc.betteradmin.model.AuthUser;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * API 访问日志过滤器（type=api）——对应 Nest 的 common/interceptors/logging.interceptor.ts：
 * 请求完成后记录 action = "method path"、detail 含 status / 耗时。
 * 注册在 JWT 认证过滤器之后，能拿到已认证用户；具体跳过规则（429 / 探针 / 日志接口 /
 * GET 降噪）与开关在 LogsWriter.recordApiLog 内维护，口径与 Nest 单点一致。
 */

public class ApiLoggingFilter extends OncePerRequestFilter {

	private final LogsWriter logsWriter;

	public ApiLoggingFilter(LogsWriter logsWriter) {
		this.logsWriter = logsWriter;
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		long start = System.currentTimeMillis();
		chain.doFilter(request, response);
		try {
			String userId = null;
			var authentication = SecurityContextHolder.getContext().getAuthentication();
			if (authentication != null && authentication.getPrincipal() instanceof AuthUser user) {
				userId = user.getId();
			}
			logsWriter.recordApiLog(request.getMethod(), request.getRequestURI(), response.getStatus(),
					System.currentTimeMillis() - start, userId,
					ClientIpResolver.leftmostForwardedIp(request), request.getHeader("user-agent"));
		} catch (Exception ignored) {
			// best-effort：日志失败不影响主流程
		}
	}
}
