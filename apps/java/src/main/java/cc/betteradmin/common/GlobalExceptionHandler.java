package cc.betteradmin.common;

import java.util.stream.Collectors;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.validation.FieldError;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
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

	/** 已有路由用了不支持的方法：对齐 Nest/Express 返回 404 NOT_FOUND（而非 500，验收差异 3.6）。 */
	@ExceptionHandler(org.springframework.web.HttpRequestMethodNotSupportedException.class)
	public ResponseEntity<ApiError> methodNotSupported(Exception ex, HttpServletRequest request) {
		return respond(request, 404, ApiError.NOT_FOUND, ex);
	}

	/** 查询参数类型转换失败 / 缺必填参数：与 Nest 的 DTO 校验一致归为 400 VALIDATION_ERROR。 */
	@ExceptionHandler({MethodArgumentTypeMismatchException.class, MissingServletRequestParameterException.class})
	public ResponseEntity<ApiError> badQueryParam(Exception ex, HttpServletRequest request) {
		return respond(request, 400, ApiError.VALIDATION_ERROR, ex);
	}

	/** 头像上传：multipart 超 2MB（对齐 Nest multer 的 413 AVATAR_FILE_TOO_LARGE）。 */
	@ExceptionHandler(MaxUploadSizeExceededException.class)
	public ResponseEntity<ApiError> uploadTooLarge(MaxUploadSizeExceededException ex, HttpServletRequest request) {
		return respond(request, 413,
				new ApiError("AVATAR_FILE_TOO_LARGE", "头像文件不能超过 2MB"), ex);
	}

	/** 缺失文件 part / multipart 解析失败：对齐 Nest 的 400 AVATAR_FILE_INVALID。 */
	@ExceptionHandler({MissingServletRequestPartException.class, MultipartException.class})
	public ResponseEntity<ApiError> missingUploadPart(Exception ex, HttpServletRequest request) {
		return respond(request, 400,
				new ApiError("AVATAR_FILE_INVALID", "未提供头像文件"), ex);
	}

	/**
	 * 非 multipart 请求打到 JSON 接口（text/plain 等，验收差异 4.7）：对齐 Nest 由
	 * ValidationPipe 对空 DTO 校验失败返回 400 VALIDATION_ERROR；头像上传路径按缺文件
	 * 映射 400 AVATAR_FILE_INVALID（Nest multer 过滤器口径）。
	 */
	@ExceptionHandler(HttpMediaTypeNotSupportedException.class)
	public ResponseEntity<ApiError> mediaTypeNotSupported(HttpMediaTypeNotSupportedException ex,
			HttpServletRequest request) {
		if (isAvatarPath(request)) {
			return respond(request, 400,
					new ApiError("AVATAR_FILE_INVALID", "未提供头像文件"), ex);
		}
		return respond(request, 400, ApiError.VALIDATION_ERROR, ex);
	}

	private static boolean isAvatarPath(HttpServletRequest request) {
		String uri = request.getRequestURI();
		return uri != null && uri.endsWith("/account/avatar");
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
