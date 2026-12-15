package cc.betteradmin.common;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.Locale;
import java.util.concurrent.ConcurrentHashMap;

import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;

import cc.betteradmin.config.EnvConfig;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * auth 接口限流——对齐 Nest 的 AuthThrottlerGuard（验收差异 3.8）：
 * 类级 @UseGuards 覆盖全部 5 个 auth 路由——login / demo-login / me / logout
 * 每 60s 20 次，refresh 每 60s 60 次；分桶 key = 路由（小写）+ 客户端 IP
 * （Express trust proxy 3 语义的 req.ip，见 ClientIpResolver）。
 *
 * 响应头语义（@nestjs/throttler 6.8.0 实测）：
 * - 窗口内放行：X-RateLimit-Limit / Remaining / Reset（窗口剩余秒数 ceil 1..60）；
 * - 超限（第 limit+1 次起）：429，仅带 Retry-After（首次 60），不带任何 X-RateLimit-*；
 * - 封锁时长 = 60s，到期后重置计数。
 *
 * 进程内计数即全局计数；THROTTLE_ENABLED 开关供契约 / e2e 主实例关闭。
 */
public class RateLimitFilter extends OncePerRequestFilter {

	private record Limit(int max) {
	}

	private static final long WINDOW_MS = 60_000L;
	private static final Limit AUTH_LIMIT = new Limit(20);
	private static final Limit REFRESH_LIMIT = new Limit(60);

	private static final class Bucket {
		long windowStart;
		int count;
		long blockedUntil;
	}

	private record Decision(boolean blocked, int limit, int remaining, long resetSeconds, long retryAfterSeconds) {
	}

	private final EnvConfig env;
	private final Map<String, Bucket> buckets = new ConcurrentHashMap<>();

	public RateLimitFilter(EnvConfig env) {
		this.env = env;
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		if (!env.throttleEnabled()) {
			chain.doFilter(request, response);
			return;
		}
		String path = request.getRequestURI().substring(request.getContextPath().length());
		String lowerPath = path.toLowerCase(Locale.ROOT);
		Limit limit = limitFor(lowerPath);
		if (limit == null) {
			chain.doFilter(request, response);
			return;
		}
		String key = lowerPath + "|" + ClientIpResolver.trustedIp(request);
		long now = System.currentTimeMillis();
		// 桶数量护栏：恶意换 IP 可造成 map 无界增长，超阈值时先清理已过期窗口
		if (buckets.size() > 100_000) {
			buckets.entrySet().removeIf(e -> {
				Bucket b = e.getValue();
				synchronized (b) {
					return now >= b.blockedUntil && now - b.windowStart >= WINDOW_MS;
				}
			});
		}
		Bucket bucket = buckets.computeIfAbsent(key, k -> new Bucket());
		Decision decision;
		synchronized (bucket) {
			if (bucket.blockedUntil > now) {
				long retryAfter = Math.max(1, (long) Math.ceil((bucket.blockedUntil - now) / 1000.0));
				decision = new Decision(true, limit.max(), 0, 0, retryAfter);
			} else {
				if (bucket.blockedUntil != 0 && bucket.blockedUntil <= now) {
					// 封锁到期：重置计数与窗口
					bucket.blockedUntil = 0;
					bucket.count = 0;
					bucket.windowStart = now;
				} else if (bucket.windowStart == 0 || now - bucket.windowStart >= WINDOW_MS) {
					bucket.windowStart = now;
					bucket.count = 0;
				}
				bucket.count++;
				if (bucket.count > limit.max()) {
					bucket.blockedUntil = now + WINDOW_MS;
					decision = new Decision(true, limit.max(), 0, 0, 60);
				} else {
					long reset = (long) Math.ceil((bucket.windowStart + WINDOW_MS - now) / 1000.0);
					reset = Math.max(1, Math.min(60, reset));
					decision = new Decision(false, limit.max(), limit.max() - bucket.count, reset, 0);
				}
			}
		}
		if (decision.blocked()) {
			response.setStatus(429);
			response.setContentType(MediaType.APPLICATION_JSON_VALUE);
			response.setCharacterEncoding(StandardCharsets.UTF_8.name());
			response.setHeader("Retry-After", String.valueOf(decision.retryAfterSeconds()));
			response.getWriter().write("{\"code\":\"TOO_MANY_REQUESTS\",\"message\":\"请求过于频繁，请稍后再试\"}");
			return;
		}
		response.setHeader("X-RateLimit-Limit", String.valueOf(decision.limit()));
		response.setHeader("X-RateLimit-Remaining", String.valueOf(decision.remaining()));
		response.setHeader("X-RateLimit-Reset", String.valueOf(decision.resetSeconds()));
		chain.doFilter(request, response);
	}

	private Limit limitFor(String lowerPath) {
		return switch (lowerPath) {
			case "/auth/login", "/auth/demo-login", "/auth/me", "/auth/logout" -> AUTH_LIMIT;
			case "/auth/refresh" -> REFRESH_LIMIT;
			default -> null;
		};
	}
}
