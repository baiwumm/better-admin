package cc.betteradmin.common;

import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import cc.betteradmin.logs.LogsWriter;
import jakarta.servlet.http.HttpServletRequest;

/**
 * 全局异常处理器——与 Nest 的 common/filters/http-exception.filter.ts 同口径：
 * 统一输出 { code, message }，除预期拦截外（>= 400）best-effort 写入 error 日志。
 *
 * 映射规则：
 * - BusinessException：状态与业务 code 原样透出；
 * - 校验异常（Bean Validation / 消息体不可读）：400 VALIDATION_ERROR，
 *   message 为字段消息 "; " 连接（Nest 对 class-validator 数组消息的 join 口径）；
 * - 404（无匹配路由 / 静态资源缺失）：code=NOT_FOUND；
 * - 其余未捕获：500 INTERNAL_ERROR。
 */
@RestControllerAdvice
public class GlobalExceptionHandler {

	private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

	private final LogsWriter logsWriter;

	public GlobalExceptionHandler(LogsWriter logsWriter) {
		this.logsWriter = logsWriter;
	}

	@ExceptionHandler(BusinessException.class)
	public ResponseEntity<ApiError> business(BusinessException ex, HttpServletRequest request) {
		return respond(request, ex.getStatus(), new ApiError(ex.getCode(), ex.getMessage()), ex);
	}

	@ExceptionHandler(MethodArgumentNotValidException.class)
	public ResponseEntity<ApiError> invalidBody(MethodArgumentNotValidException ex, HttpServletRequest request) {
		String message = ex.getBindingResult().getFieldErrors().stream()
				.map(GlobalExceptionHandler::fieldMessage)
				.collect(Collectors.joining("; "));
		if (message.isBlank()) {
			message = ApiError.VALIDATION_ERROR.message();
		}
		return respond(request, 400, new ApiError(ApiError.VALIDATION_ERROR.code(), message), ex);
	}

	@ExceptionHandler(HandlerMethodValidationException.class)
	public ResponseEntity<ApiError> invalidParam(HandlerMethodValidationException ex, HttpServletRequest request) {
		return respond(request, 400, ApiError.VALIDATION_ERROR, ex);
	}

	@ExceptionHandler(HttpMessageNotReadableException.class)
	public ResponseEntity<ApiError> unreadable(HttpMessageNotReadableException ex, HttpServletRequest request) {
		return respond(request, 400, ApiError.VALIDATION_ERROR, ex);
	}

	@ExceptionHandler(NoResourceFoundException.class)
	public ResponseEntity<ApiError> noResource(NoResourceFoundException ex, HttpServletRequest request) {
		return respond(request, 404, ApiError.NOT_FOUND, ex);
	}

	/**
	 * 方法级权限拒绝（@PreAuthorize 抛 AuthorizationDeniedException，是
	 * AccessDeniedException 子类）：必须 rethrow 交给 Security 的
	 * ExceptionTranslationFilter → 403 accessDeniedHandler（{code:FORBIDDEN}），
	 * 否则会被下方 Exception 兜底吃成 500（Nest 的 PermissionsGuard 对齐 403）。
	 */
	@ExceptionHandler(org.springframework.security.access.AccessDeniedException.class)
	public void accessDenied(org.springframework.security.access.AccessDeniedException ex) throws Exception {
		throw ex;
	}

	@ExceptionHandler(Exception.class)
	public ResponseEntity<ApiError> internal(Exception ex, HttpServletRequest request) {
		return respond(request, 500, ApiError.INTERNAL_ERROR, ex);
	}

	private static String fieldMessage(FieldError fe) {
		return fe.getField() + " " + (fe.getDefaultMessage() == null ? "不合法" : fe.getDefaultMessage());
	}

	private ResponseEntity<ApiError> respond(HttpServletRequest request, int status, ApiError body, Exception cause) {
		logsWriter.recordError(request, status, body.code(), body.message(), cause);
		if (status >= 500) {
			log.error("[{}] {}", body.code(), body.message(), cause);
		}
		return ResponseEntity.status(HttpStatus.valueOf(status)).body(body);
	}
}
