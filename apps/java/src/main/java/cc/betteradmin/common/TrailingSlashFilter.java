package cc.betteradmin.common;

import java.io.IOException;

import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;

/**
 * 尾斜杠宽松（验收差异 3.6）——对齐 Express 路由默认行为：路径末尾多一个 / 时
 * 剥掉后再进 Security 与 Spring MVC（保留 query string；不改变路径参数值大小写）。
 * 作为最早注册的 servlet 过滤器（HIGHEST_PRECEDENCE），先于安全链与其余自定义过滤器。
 */
public class TrailingSlashFilter extends OncePerRequestFilter {

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		String uri = request.getRequestURI();
		String contextPath = request.getContextPath();
		if (uri != null && uri.endsWith("/") && uri.length() > (contextPath == null ? 0 : contextPath.length()) + 1) {
			String normalized = uri.substring(0, uri.length() - 1);
			HttpServletRequest wrapper = new HttpServletRequestWrapper(request) {
				@Override
				public String getRequestURI() {
					return normalized;
				}

				@Override
				public String getServletPath() {
					String path = super.getServletPath();
					if (path != null && path.length() > 1 && path.endsWith("/")) {
						return path.substring(0, path.length() - 1);
					}
					return path;
				}
			};
			chain.doFilter(wrapper, response);
			return;
		}
		chain.doFilter(request, response);
	}
}
