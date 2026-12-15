package cc.betteradmin.common;

import java.io.IOException;

import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.ContentCachingRequestWrapper;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * 对需要「字段是否缺省」语义或原始枚举值校验的 JSON 路由缓存请求体（见 RequestBodies）：
 * PUT /account/profile、/notices/{id}、/users/{id}、/roles/{id}、/menus/{id}、
 * /dict/types/{code}、/dict/items/{id}、/org/depts/{id}，以及 POST /notices、/users。
 * 请求体上限由 BodySizeFilter（100kb）先行把关。
 */
public class JsonBodyCaptureFilter extends OncePerRequestFilter {

	private static final String PUT_PATH_REGEX = "/(account/profile|notices/[^/]+|users/[^/]+|roles/[^/]+"
			+ "|menus/[^/]+|dict/types/[^/]+|dict/items/[^/]+|org/depts/[^/]+)";

	@Override
	protected boolean shouldNotFilter(HttpServletRequest request) {
		String method = request.getMethod();
		String path = request.getRequestURI().substring(request.getContextPath().length());
		if ("PUT".equalsIgnoreCase(method)) {
			return !path.matches(PUT_PATH_REGEX);
		}
		if ("POST".equalsIgnoreCase(method)) {
			return !("/notices".equals(path) || "/users".equals(path));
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
