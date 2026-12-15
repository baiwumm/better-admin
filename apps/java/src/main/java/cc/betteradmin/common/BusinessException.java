package cc.betteradmin.common;

/** 携带 HTTP 状态与业务码的业务异常，由 GlobalExceptionHandler 统一转为 { code, message }。 */
public class BusinessException extends RuntimeException {

	private final int status;
	private final String code;

	public BusinessException(int status, String code, String message) {
		super(message);
		this.status = status;
		this.code = code;
	}

	public BusinessException(int status, ApiError error) {
		this(status, error.code(), error.message());
	}

	public int getStatus() {
		return status;
	}

	public String getCode() {
		return code;
	}

	/** 便捷工厂：401 未认证（code=UNAUTHORIZED） */
	public static BusinessException unauthorized() {
		return new BusinessException(401, ApiError.UNAUTHORIZED);
	}

	/** 便捷工厂：400 校验错误（code=VALIDATION_ERROR） */
	public static BusinessException validation() {
		return new BusinessException(400, ApiError.VALIDATION_ERROR);
	}

	/** 便捷工厂：404 资源不存在（code 可覆盖为业务码） */
	public static BusinessException notFound(String code, String message) {
		return new BusinessException(404, code, message);
	}
}
