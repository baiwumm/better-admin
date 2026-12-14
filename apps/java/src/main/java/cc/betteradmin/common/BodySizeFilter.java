package cc.betteradmin.common;

import java.io.IOException;
import java.nio.charset.StandardCharsets;

import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * JSON 请求体上限 100kb（对齐清单第 8 项，Nest 的 NestFactory JSON body 默认 limit）：
 * 超限 413 { code: INTERNAL_ERROR, message: "request entity too large" }——
 * Nest 侧由 body-parser 抛 PayloadTooLargeError、全局过滤器按原状态透出（无业务码）。
 * 文件上传（multipart）不受本过滤器约束，其超限行为在 B3 头像上传处对齐。
 */

@Order(-150)
public class BodySizeFilter extends OncePerRequestFilter {

	private static final long MAX_JSON_BYTES = 100L * 1024L;

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		String contentType = request.getContentType();
		boolean jsonBody = contentType != null && contentType.toLowerCase().contains("application/json");
		if (jsonBody) {
			long length = request.getContentLengthLong();
			if (length > MAX_JSON_BYTES) {
				response.setStatus(413);
				response.setContentType(MediaType.APPLICATION_JSON_VALUE);
				response.setCharacterEncoding(StandardCharsets.UTF_8.name());
				response.getWriter().write("{\"code\":\"INTERNAL_ERROR\",\"message\":\"request entity too large\"}");
				return;
			}
		}
		chain.doFilter(request, response);
	}
}
