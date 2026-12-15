package cc.betteradmin.common;

import java.io.IOException;

import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingRequestWrapper;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * 对需要「字段是否缺省」语义的 PUT 路由缓存请求体（见 RequestBodies）：
 * PUT /account/profile（缺省字段不修改）与 PUT /notices/{id}（缺省 scopeTargets 不清空范围）。
 * 仅作用于这两类路由；请求体上限由 BodySizeFilter（100kb）先行把关。
 */
public class JsonBodyCaptureFilter extends OncePerRequestFilter {

	@Override
	protected boolean shouldNotFilter(HttpServletRequest request) {
		String method = request.getMethod();
		String path = request.getRequestURI().substring(request.getContextPath().length());
		if ("PUT".equalsIgnoreCase(method)) {
			return !("/account/profile".equals(path) || path.matches("/notices/[^/]+"));
		}
		if ("POST".equalsIgnoreCase(method)) {
			return !"/notices".equals(path);
		}
		return true;
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		ContentCachingRequestWrapper wrapper = new ContentCachingRequestWrapper(request, 100 * 1024);
		request.setAttribute(RequestBodies.CACHED_BODY_ATTRIBUTE, wrapper);
		chain.doFilter(wrapper, response);
	}
}
