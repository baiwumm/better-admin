package cc.betteradmin.common;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;

import cc.betteradmin.config.EnvConfig;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * auth 接口限流——对应 Nest 的 common/guards/auth-throttler.guard.ts（契约 v1.14.1）：
 * login / demo-login 每 60s 20 次，refresh 每 60s 60 次；分桶 key = 路由 + 客户端 IP
 * （trust proxy 3 语义的 req.ip，见 ClientIpResolver），固定窗口；超限统一 429
 * { code: 'TOO_MANY_REQUESTS' }，带 X-RateLimit-* 与 Retry-After 头。
 *
 * 进程内计数即全局计数（Nest 同款部署形态，无需 Redis）；THROTTLE_ENABLED 开关供
 * 契约 / e2e 主实例关闭（避免登录类用例被自身限流打断）。
 */

public class RateLimitFilter extends OncePerRequestFilter {

	private record Limit(int max) {
	}

	private static final long WINDOW_MS = 60_000L;
	/** auth 公开口限流阈值：login / demo-login 收紧防爆破与免密刷会话 */
	private static final Limit LOGIN_LIMIT = new Limit(20);
	/** refresh 单独放宽：多用户共享出口 IP 时令牌可能集中过期、集中刷新 */
	private static final Limit REFRESH_LIMIT = new Limit(60);

	private record Window(long startMs, AtomicLong count) {
	}

	private final EnvConfig env;
	private final Map<String, Window> buckets = new ConcurrentHashMap<>();

	public RateLimitFilter(EnvConfig env) {
		this.env = env;
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		if (!env.throttleEnabled() || !"POST".equalsIgnoreCase(request.getMethod())) {
			chain.doFilter(request, response);
			return;
		}
		Limit limit = limitFor(request.getRequestURI().substring(request.getContextPath().length()));
		if (limit == null) {
			chain.doFilter(request, response);
			return;
		}
		String key = request.getRequestURI().substring(request.getContextPath().length()) + "|" + ClientIpResolver.trustedIp(request);
		long now = System.currentTimeMillis();
		// 桶数量护栏：恶意换 IP 可造成 map 无界增长，超阈值时先清掉过期窗口
		if (buckets.size() > 100_000) {
			buckets.entrySet().removeIf(e -> now - e.getValue().startMs() >= WINDOW_MS);
		}
		Window window = buckets.compute(key, (k, existing) -> {
			if (existing == null || now - existing.startMs() >= WINDOW_MS) {
				return new Window(now, new AtomicLong(1));
			}
			existing.count().incrementAndGet();
			return existing;
		});
		long used = window.count().get();
		long windowEnd = window.startMs() + WINDOW_MS;

		response.setHeader("X-RateLimit-Limit", String.valueOf(limit.max()));
		response.setHeader("X-RateLimit-Remaining", String.valueOf(Math.max(0, limit.max() - used)));
		response.setHeader("X-RateLimit-Reset", String.valueOf(windowEnd / 1000));

		if (used > limit.max()) {
			response.setStatus(429);
			response.setContentType(MediaType.APPLICATION_JSON_VALUE);
			response.setCharacterEncoding(StandardCharsets.UTF_8.name());
			response.setHeader("Retry-After", String.valueOf(Math.max(1, (windowEnd - now) / 1000)));
			response.getWriter().write("{\"code\":\"TOO_MANY_REQUESTS\",\"message\":\"请求过于频繁，请稍后再试\"}");
			return;
		}
		chain.doFilter(request, response);
	}

	private Limit limitFor(String path) {
		return switch (path) {
			case "/auth/login", "/auth/demo-login" -> LOGIN_LIMIT;
			case "/auth/refresh" -> REFRESH_LIMIT;
			default -> null;
		};
	}
}
