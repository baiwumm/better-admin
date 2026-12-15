package cc.betteradmin.common;

import java.io.IOException;
import java.util.Random;

import org.springframework.core.annotation.Order;
import org.springframework.web.filter.OncePerRequestFilter;

import cc.betteradmin.config.EnvConfig;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * 全局安全响应头——对应 Nest 的 common/security-headers.ts（helmet 默认集 + 自定 CSP）：
 * CSP 的 script-src 带 per-request nonce（Scalar 文档页内联脚本使用；Java 端暂无文档页，
 * 保留同款头形态）；upgrade-insecure-requests 仅生产环境。
 */

@Order(-200)
public class SecurityHeadersFilter extends OncePerRequestFilter {

	private static final Random RANDOM = new Random();
	private static final char[] NONCE_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789".toCharArray();

	private final EnvConfig env;

	public SecurityHeadersFilter(EnvConfig env) {
		this.env = env;
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		StringBuilder nonce = new StringBuilder(22);
		for (int i = 0; i < 22; i++) {
			nonce.append(NONCE_CHARS[RANDOM.nextInt(NONCE_CHARS.length)]);
		}
		String csp = "default-src 'self';base-uri 'self';font-src 'self' https: data:;form-action 'self';"
				+ "frame-ancestors 'self';img-src 'self' data: https:;object-src 'none';script-src-attr 'none';"
				+ "script-src 'self' 'nonce-" + nonce + "';style-src 'self' 'unsafe-inline';connect-src 'self'"
				+ ("production".equals(env.envRaw("NODE_ENV")) ? ";upgrade-insecure-requests" : "");
		response.setHeader("Content-Security-Policy", csp);
		response.setHeader("Cross-Origin-Opener-Policy", "same-origin");
		response.setHeader("Cross-Origin-Resource-Policy", "same-origin");
		response.setHeader("Origin-Agent-Cluster", "?1");
		response.setHeader("Referrer-Policy", "no-referrer");
		response.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
		response.setHeader("X-Content-Type-Options", "nosniff");
		response.setHeader("X-DNS-Prefetch-Control", "off");
		response.setHeader("X-Download-Options", "noopen");
		response.setHeader("X-Frame-Options", "SAMEORIGIN");
		response.setHeader("X-Permitted-Cross-Domain-Policies", "none");
		chain.doFilter(request, response);
	}
}
