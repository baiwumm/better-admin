package cc.betteradmin.common;

import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.HandlerInterceptor;

import cc.betteradmin.logs.LogsWriter;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * API 访问日志拦截器（type=api）——对齐 Nest 的 common/interceptors/logging.interceptor.ts
 * （验收差异 4.1）：只对匹配到控制器方法（HandlerMethod）的请求记录，因此：
 * 鉴权 401 / 权限 403（在进入控制器之前被拒绝）与未匹配路由 404 不会写 api 日志；
 * 控制器内抛出的业务异常仍会在 afterCompletion 记录。action 含 query string
 * （method + originalUrl 口径），跳过规则与开关沿用 LogsWriter.recordApiLog。
 */
public class ApiLoggingInterceptor implements HandlerInterceptor {

	/** 安全入口点 / 拒绝处理器写入：本次请求跳过 api 日志（对齐 Nest 守卫先于拦截器）。 */
	public static final String SKIP_ATTRIBUTE = "cc.betteradmin.skipApiLog";

	private static final String START_ATTRIBUTE = "cc.betteradmin.apiLogStart";
	private static final String USER_ATTRIBUTE = "cc.betteradmin.apiLogUserId";

	private final LogsWriter logsWriter;

	public ApiLoggingInterceptor(LogsWriter logsWriter) {
		this.logsWriter = logsWriter;
	}

	@Override
	public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
		if (handler instanceof HandlerMethod) {
			request.setAttribute(START_ATTRIBUTE, System.currentTimeMillis());
			request.setAttribute(USER_ATTRIBUTE, OperatorContexts.currentUserId());
		}
		return true;
	}

	@Override
	public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler,
			Exception ex) {
		Object start = request.getAttribute(START_ATTRIBUTE);
		if (!(start instanceof Long startMs)) {
			return;
		}
		request.removeAttribute(START_ATTRIBUTE);
		if (Boolean.TRUE.equals(request.getAttribute(SKIP_ATTRIBUTE))) {
			return;
		}
		// 方法级权限拒绝（@PreAuthorize 抛 AccessDeniedException）在控制器方法调用前发生，
		// 与 Nest 权限守卫先于拦截器一致：不写 api 日志（error 日志由 accessDeniedHandler 写）
		if (ex instanceof org.springframework.security.access.AccessDeniedException) {
			return;
		}
		try {
			String path = request.getRequestURI()
					+ (request.getQueryString() != null ? "?" + request.getQueryString() : "");
			Object userId = request.getAttribute(USER_ATTRIBUTE);
			logsWriter.recordApiLog(request.getMethod(), path, response.getStatus(),
					System.currentTimeMillis() - startMs,
					userId instanceof String s ? s : null,
					// 行级 ip 与限流同口径取 trust proxy 解析后的客户端 IP；
					// XFF[0] 可由客户端伪造，不能作为审计行级 IP。
					ClientIpResolver.trustedIp(request), request.getHeader("user-agent"));
		} catch (Exception ignored) {
			// best-effort：日志失败不影响主流程
		}
	}
}
