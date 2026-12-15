package cc.betteradmin.common;

import jakarta.servlet.http.HttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.util.ContentCachingRequestWrapper;

import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

import java.util.Set;

/**
 * 读取当前 JSON 请求体的原始键集合，用于还原 Nest 的「缺省 = 不修改」语义。
 *
 * 生成模型（OpenAPI 无法表达 absent 与显式 null 的区别）在缺省字段上会落默认值
 * （tags 默认空数组、scopeTargets 默认空数组等），单靠 DTO 无法判断客户端是否
 * 真的提交了该字段。JsonBodyCaptureFilter 对需要 presence 的 PUT 路由包一层
 * ContentCachingRequestWrapper，Jackson 解析后此处可重读缓存字节并查键是否存在。
 */
public final class RequestBodies {

	/** 过滤器把缓存包装器挂在请求属性上的 key。 */
	public static final String CACHED_BODY_ATTRIBUTE = "cc.betteradmin.cachedJsonBody";

	private static final ObjectMapper MAPPER = new ObjectMapper();

	private RequestBodies() {
	}

	/** 当前请求的 JSON 对象根节点；非缓存路由或解析失败返回 null。 */
	public static JsonNode currentJson() {
		var attrs = RequestContextHolder.getRequestAttributes();
		if (!(attrs instanceof ServletRequestAttributes servletAttrs)) {
			return null;
		}
		HttpServletRequest request = servletAttrs.getRequest();
		Object wrapper = request.getAttribute(CACHED_BODY_ATTRIBUTE);
		if (!(wrapper instanceof ContentCachingRequestWrapper caching)) {
			return null;
		}
		byte[] bytes = caching.getContentAsByteArray();
		if (bytes.length == 0) {
			return null;
		}
		try {
			JsonNode node = MAPPER.readTree(bytes);
			return node != null && node.isObject() ? node : null;
		} catch (Exception e) {
			return null;
		}
	}

	/** 请求体是否显式包含某字段（含显式 null）。 */
	public static boolean has(JsonNode body, String field) {
		return body != null && body.has(field);
	}

	/**
	 * 可空枚举字段的原始值校验：生成模型对 nullable 枚举的 fromValue 遇到未知值返回 null，
	 * 会与「未传」混淆（3.3(b)）；这里按原始 JSON 校验「出现且非 null 时必须是允许的字符串」。
	 */
	public static void validateNullableEnumField(JsonNode body, String field, Set<String> allowed) {
		if (body == null || !body.has(field)) {
			return;
		}
		JsonNode node = body.get(field);
		if (node == null || node.isNull()) {
			return;
		}
		if (!node.isString() || !allowed.contains(node.asText())) {
			throw BusinessException.validation();
		}
	}
}
