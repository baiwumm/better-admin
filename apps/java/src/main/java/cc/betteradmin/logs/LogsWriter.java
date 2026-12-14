package cc.betteradmin.logs;

import org.jooq.DSLContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import cc.betteradmin.common.ClientIpResolver;
import cc.betteradmin.common.Ids;
import cc.betteradmin.config.EnvConfig;
import cc.betteradmin.jooq.tables.Logs;
import jakarta.servlet.http.HttpServletRequest;

import static org.jooq.impl.DSL.field;

/**
 * 日志写入（type=login / api / error）——与 Nest 的 writeLog / LoggingInterceptor /
 * HttpExceptionFilter.recordErrorLog 同口径，best-effort：失败仅打印，不影响主流程。
 *
 * detail 是 jsonb 列：jOOQ 生成类把 jsonb 视为 varchar（DDLDatabase 经 H2 转译），
 * 写入需显式 ::jsonb 转译，否则 pgjdbc 以 varchar 类型发参报「类型不匹配」。
 */
@Component
public class LogsWriter {

	private static final Logger log = LoggerFactory.getLogger(LogsWriter.class);
	private static final Logs LOGS = Logs.LOGS;

	private final DSLContext dsl;
	private final EnvConfig env;

	public LogsWriter(DSLContext dsl, EnvConfig env) {
		this.dsl = dsl;
		this.env = env;
	}

	/** 登录 / 登出日志（auth.service.writeLog）：无开关，登录审计恒写。 */
	public void recordAuthLog(String type, String action, String userId, String ip, String userAgent) {
		insert(type, action, userId, ip, userAgent, null);
	}

	/**
	 * 操作日志（type=operation，users/roles/menus/dict/logs 各模块 writeLog）：
	 * detail 为序列化后的 JSON 对象文本（jsonb 落库），无开关恒写。
	 */
	public void recordOperationLog(String action, String userId, String detailJson) {
		insert("operation", action, userId, null, null, detailJson);
	}

	/** API 访问日志（logging.interceptor）：LOG_API_ENABLED 开关，429 与探针 / 日志接口不记。 */
	public void recordApiLog(String method, String path, int status, long durationMs,
			String userId, String ip, String userAgent) {
		if (!env.logApiEnabled() || status == 429) {
			return;
		}
		if (path.startsWith("/api/logs") || path.startsWith("/api/health")) {
			return;
		}
		if (env.logApiSkipGet() && "GET".equalsIgnoreCase(method)) {
			return;
		}
		String detail = "{\"status\":" + status + ",\"durationMs\":" + durationMs + "}";
		insert("api", method + " " + path, userId, ip, userAgent, detail);
	}

	/**
	 * 错误日志（http-exception.filter.recordErrorLog）：LOG_ERROR_ENABLED 开关；
	 * DEMO_READONLY / TOO_MANY_REQUESTS / 未携带 Authorization 的 401 属预期拦截不落库。
	 */
	public void recordError(HttpServletRequest request, int status, String code, String message, Exception cause) {
		if (!env.logErrorEnabled()) {
			return;
		}
		if ("DEMO_READONLY".equals(code) || "TOO_MANY_REQUESTS".equals(code)) {
			return;
		}
		String auth = request.getHeader("Authorization");
		if (status == 401 && (auth == null || auth.isBlank())) {
			return;
		}
		try {
			String path = request.getRequestURI()
					+ (request.getQueryString() != null ? "?" + request.getQueryString() : "");
			String detail = "{\"code\":\"" + escape(code) + "\",\"message\":\"" + escape(message)
					+ "\",\"path\":\"" + escape(path) + "\",\"method\":\"" + request.getMethod()
					+ "\",\"clientIp\":\"" + escape(ClientIpResolver.trustedIp(request))
					+ "\",\"stack\":\"" + escape(cause == null ? "" : String.valueOf(cause)) + "\"}";
			insert("error", "error." + status, currentUserId(request),
					ClientIpResolver.leftmostForwardedIp(request), request.getHeader("user-agent"), detail);
		} catch (Exception e) {
			log.error("[logs] 写入 error 日志失败", e);
		}
	}

	private static String currentUserId(HttpServletRequest request) {
		Object principal = request.getUserPrincipal();
		if (principal instanceof org.springframework.security.authentication.UsernamePasswordAuthenticationToken auth
				&& auth.getPrincipal() instanceof cc.betteradmin.model.AuthUser user) {
			return user.getId();
		}
		return null;
	}

	private static String escape(String raw) {
		return raw == null ? "" : raw.replace("\\", "\\\\").replace("\"", "\\\"")
				.replace("\n", "\\n").replace("\r", "");
	}

	private void insert(String type, String action, String userId, String ip, String userAgent, String detailJson) {
		try {
			var step = dsl.insertInto(LOGS)
					.set(LOGS.ID, Ids.nextId())
					.set(LOGS.TYPE, type)
					.set(LOGS.USER_ID, userId)
					.set(LOGS.ACTION, action)
					.set(LOGS.IP, ip)
					.set(LOGS.USER_AGENT, userAgent)
					.set(LOGS.CREATED_AT, java.time.OffsetDateTime.now());
			// detail 为空时不写该列（列默认 NULL）：setNull 以 varchar 发参会被 jsonb 列拒绝
			if (detailJson != null) {
				step.set(LOGS.DETAIL, field("{0}::jsonb", String.class, detailJson));
			}
			step.execute();
		} catch (Exception e) {
			log.error("[logs] 写入日志失败: type={} action={}", type, action, e);
		}
	}
}
