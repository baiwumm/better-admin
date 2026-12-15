package cc.betteradmin.common;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ReadListener;
import jakarta.servlet.ServletException;
import jakarta.servlet.ServletInputStream;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;

/**
 * JSON 请求体上限 100kb（对齐清单第 8 项 / 验收差异 3.7）：
 * 超限 413 { code: INTERNAL_ERROR, message: "request entity too large" }。
 * 已知 Content-Length 超限直接拒绝；chunked（长度未知）按实际读取字节计数，
 * 最多缓冲 MAX+1 字节判断，未超限时用可重复读包装请求把字节交给下游。
 * 文件上传（multipart）不受本过滤器约束。
 */

@Order(-150)
public class BodySizeFilter extends OncePerRequestFilter {

	private static final long MAX_JSON_BYTES = 100L * 1024L;

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		String contentType = request.getContentType();
		boolean jsonBody = contentType != null && contentType.toLowerCase().contains("application/json");
		if (!jsonBody) {
			chain.doFilter(request, response);
			return;
		}
		long length = request.getContentLengthLong();
		if (length > MAX_JSON_BYTES) {
			tooLarge(response);
			return;
		}
		if (length >= 0) {
			chain.doFilter(request, response);
			return;
		}
		// chunked / 未知长度：流式累计至 MAX+1 字节
		int limit = (int) MAX_JSON_BYTES + 1;
		byte[] buffer = new byte[limit];
		int total = 0;
		ServletInputStream input = request.getInputStream();
		while (total < limit) {
			int read = input.read(buffer, total, limit - total);
			if (read < 0) {
				break;
			}
			total += read;
		}
		if (total > MAX_JSON_BYTES) {
			tooLarge(response);
			return;
		}
		chain.doFilter(new CachedBodyRequest(request, Arrays.copyOf(buffer, total)), response);
	}

	private static void tooLarge(HttpServletResponse response) throws IOException {
		response.setStatus(413);
		response.setContentType(MediaType.APPLICATION_JSON_VALUE);
		response.setCharacterEncoding(StandardCharsets.UTF_8.name());
		response.getWriter().write("{\"code\":\"INTERNAL_ERROR\",\"message\":\"request entity too large\"}");
	}

	private static final class CachedBodyRequest extends HttpServletRequestWrapper {

		private final byte[] body;

		CachedBodyRequest(HttpServletRequest request, byte[] body) {
			super(request);
			this.body = body;
		}

		@Override
		public ServletInputStream getInputStream() {
			var delegate = new java.io.ByteArrayInputStream(body);
			return new ServletInputStream() {
				@Override
				public int read() {
					return delegate.read();
				}

				@Override
				public int read(byte[] b, int off, int len) {
					return delegate.read(b, off, len);
				}

				@Override
				public boolean isFinished() {
					return delegate.available() == 0;
				}

				@Override
				public boolean isReady() {
					return true;
				}

				@Override
				public void setReadListener(ReadListener readListener) {
					throw new UnsupportedOperationException();
				}
			};
		}

		@Override
		public java.io.BufferedReader getReader() {
			return new java.io.BufferedReader(
					new java.io.InputStreamReader(getInputStream(), StandardCharsets.UTF_8));
		}

		@Override
		public long getContentLengthLong() {
			return body.length;
		}

		@Override
		public int getContentLength() {
			return body.length;
		}
	}
}
