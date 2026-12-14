package cc.betteradmin.common;

/**
 * 统一错误体（与 openapi.yaml 的 Error schema 一致：只有 code 与 message）。
 * 校验类错误只保证 code 正确，message 文案不逐字复刻 Nest（契约测试不断言文案）。
 */
public record ApiError(String code, String message) {

	/** 单例化常用码，语义与 Nest 各处抛出的业务码一一对应（错误码清单见契约）。 */
	public static final ApiError VALIDATION_ERROR = new ApiError("VALIDATION_ERROR", "请求参数不合法");
	public static final ApiError UNAUTHORIZED = new ApiError("UNAUTHORIZED", "未登录或 token 无效");
	public static final ApiError NOT_FOUND = new ApiError("NOT_FOUND", "接口不存在");
	public static final ApiError INTERNAL_ERROR = new ApiError("INTERNAL_ERROR", "服务器内部错误");
	public static final ApiError INVALID_CREDENTIALS = new ApiError("INVALID_CREDENTIALS", "用户名或密码错误");
	public static final ApiError USER_DISABLED = new ApiError("USER_DISABLED", "账号已停用，请联系管理员");
	public static final ApiError REFRESH_TOKEN_INVALID = new ApiError("REFRESH_TOKEN_INVALID", "refreshToken 无效或已过期");
	public static final ApiError DEMO_READONLY = new ApiError("DEMO_READONLY", "演示环境，禁止修改数据");
	public static final ApiError TOO_MANY_REQUESTS = new ApiError("TOO_MANY_REQUESTS", "请求过于频繁，请稍后再试");
	public static final ApiError DEMO_USER_NOT_AVAILABLE = new ApiError("DEMO_USER_NOT_AVAILABLE", "演示账号暂不可用，请稍后再试");
}
