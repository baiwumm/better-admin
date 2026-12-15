package cc.betteradmin.common;

import java.util.List;

import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import jakarta.servlet.http.HttpServletRequest;

/**
 * 列表接口 query 参数校验（验收差异 3.4）——对齐 Nest DTO 的 @Type/@IsInt/@Min/@IsIn：
 *
 * - 受管参数只要在 query 中出现（含空串 / 纯空白），非法即 400 VALIDATION_ERROR；
 * - 未出现则交由默认值处理；
 * - page / pageSize 先按字符串 ^\d+$ 再转整数比较（避免 Spring 对空串 / 负数的宽松差异）；
 * - 枚举大小写敏感（Nest @IsIn）；sort 不做白名单校验（契约允许静默回落默认列）。
 */
public final class QueryParams {

	private static final java.util.Set<Integer> PAGE_SIZES = java.util.Set.of(10, 20, 30, 40, 50);

	private QueryParams() {
	}

	private static String value(String name) {
		var attrs = RequestContextHolder.getRequestAttributes();
		if (!(attrs instanceof ServletRequestAttributes servletAttrs)) {
			return null;
		}
		HttpServletRequest request = servletAttrs.getRequest();
		String[] values = request.getParameterValues(name);
		if (values == null || values.length == 0) {
			return null;
		}
		return values[0] == null ? "" : values[0];
	}

	public static void validatePagination() {
		validatePage();
		validatePageSize();
	}

	public static void validatePage() {
		String raw = value("page");
		if (raw == null) {
			return;
		}
		if (!raw.matches("\\d+")) {
			throw BusinessException.validation();
		}
		int page;
		try {
			page = Integer.parseInt(raw);
		} catch (NumberFormatException e) {
			throw BusinessException.validation();
		}
		if (page < 1) {
			throw BusinessException.validation();
		}
	}

	public static void validatePageSize() {
		String raw = value("pageSize");
		if (raw == null) {
			return;
		}
		if (!raw.matches("\\d+")) {
			throw BusinessException.validation();
		}
		int pageSize;
		try {
			pageSize = Integer.parseInt(raw);
		} catch (NumberFormatException e) {
			throw BusinessException.validation();
		}
		if (!PAGE_SIZES.contains(pageSize)) {
			throw BusinessException.validation();
		}
	}

	public static void validateOptionalEnum(String name, String... allowed) {
		String raw = value(name);
		if (raw == null) {
			return;
		}
		if (!List.of(allowed).contains(raw)) {
			throw BusinessException.validation();
		}
	}

	public static void validateRequiredEnum(String name, String... allowed) {
		if (value(name) == null) {
			throw BusinessException.validation();
		}
		validateOptionalEnum(name, allowed);
	}
}
