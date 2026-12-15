package cc.betteradmin.common;

import java.lang.reflect.Type;
import java.util.regex.Pattern;

import org.springframework.core.MethodParameter;
import org.springframework.http.HttpInputMessage;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.RequestBodyAdvice;

import cc.betteradmin.model.AccountProfileUpdateRequest;

/**
 * 个人链接字段的校验前预处理（验收差异 3.2）：
 * Nest 的 UpdateAccountProfileDto 用 class-transformer @Transform(stripPrefix) 在
 * class-validator 之前剥离 website / githubUsername / xUsername 前缀；生成模型上的
 * @Size(max=...) 校验发生在参数绑定之后、服务层之前，若不在校验前剥离，带前缀的
 * 合法输入会被长度注解误杀。RequestBodyAdvice.afterBodyRead 在 Bean Validation 之前
 * 调用；服务层仍会再做一次同口径归一（幂等）与格式校验。
 */
@ControllerAdvice
public class AccountProfilePrefixAdvice implements RequestBodyAdvice {

	private static final Pattern WEBSITE_PREFIX = Pattern.compile("^https?://", Pattern.CASE_INSENSITIVE);
	private static final Pattern GITHUB_PREFIX = Pattern.compile(
			"^(?:https?://)?(?:www\\.)?github\\.com/", Pattern.CASE_INSENSITIVE);
	private static final Pattern X_PREFIX = Pattern.compile(
			"^(?:https?://)?(?:www\\.)?(?:x|twitter)\\.com/", Pattern.CASE_INSENSITIVE);

	@Override
	public boolean supports(MethodParameter methodParameter, Type targetType,
			Class<? extends HttpMessageConverter<?>> converterType) {
		return targetType instanceof Class<?> clazz && AccountProfileUpdateRequest.class.isAssignableFrom(clazz);
	}

	@Override
	public HttpInputMessage beforeBodyRead(HttpInputMessage inputMessage, MethodParameter parameter, Type targetType,
			Class<? extends HttpMessageConverter<?>> converterType) {
		return inputMessage;
	}

	@Override
	public Object afterBodyRead(Object body, HttpInputMessage inputMessage, MethodParameter parameter, Type targetType,
			Class<? extends HttpMessageConverter<?>> converterType) {
		if (body instanceof AccountProfileUpdateRequest request) {
			request.setWebsite(strip(request.getWebsite(), WEBSITE_PREFIX));
			request.setGithubUsername(strip(request.getGithubUsername(), GITHUB_PREFIX));
			request.setxUsername(strip(request.getxUsername(), X_PREFIX));
		}
		return body;
	}

	@Override
	public Object handleEmptyBody(Object body, HttpInputMessage inputMessage, MethodParameter parameter, Type targetType,
			Class<? extends HttpMessageConverter<?>> converterType) {
		return body;
	}

	private static String strip(String raw, Pattern prefix) {
		if (raw == null) {
			return null;
		}
		String stripped = prefix.matcher(raw.trim()).replaceFirst("");
		return stripped.isEmpty() ? null : stripped;
	}
}
