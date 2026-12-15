package cc.betteradmin.common;

import java.util.regex.Pattern;

import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;

/**
 * 密码策略（契约 v1.8.0）——与 Nest 的 common/validators/password-policy.ts 同口径，
 * 三个设置密码入口共用：POST /users（初始）、POST /users/:id/reset-password、
 * PUT /account/password（B3）。
 *
 * 格式规则在 UserCreateRequest / ResetPasswordRequest 的 Bean Validation 注解上
 * （8-20 位、可打印 ASCII、字母+数字），DTO 层已拦截；本类补跨字段业务规则：
 * - 不能包含用户名（用户名 ≥ 3 位才检查，不区分大小写）→ 400 PASSWORD_CONTAINS_USERNAME；
 * - 不能与当前密码相同（bcrypt 比对现有 hash）→ 400 PASSWORD_SAME_AS_OLD。
 * 登录不校验策略：存量不合规密码静默兼容。
 */
public final class PasswordPolicy {

	public static final int MIN_LENGTH = 8;
	public static final int MAX_LENGTH = 20;
	/** 用户名短于该长度时跳过包含检查（否则单字符用户名几乎无法设置任何密码） */
	public static final int USERNAME_CHECK_MIN_LENGTH = 3;

	private static final Pattern PRINTABLE_ASCII = Pattern.compile("^[\\x21-\\x7E]+$");

	private PasswordPolicy() {
	}

	public static boolean formatValid(String password) {
		return password != null
				&& password.length() >= MIN_LENGTH
				&& password.length() <= MAX_LENGTH
				&& PRINTABLE_ASCII.matcher(password).matches()
				&& password.matches(".*[A-Za-z].*")
				&& password.matches(".*[0-9].*");
	}

	public static boolean containsUsername(String password, String username) {
		if (username == null || username.length() < USERNAME_CHECK_MIN_LENGTH) {
			return false;
		}
		return password.toLowerCase().contains(username.toLowerCase());
	}

	/** 密码含用户名 → 400 PASSWORD_CONTAINS_USERNAME */
	public static void assertNotContainingUsername(String password, String username) {
		if (containsUsername(password, username)) {
			throw new BusinessException(400, "PASSWORD_CONTAINS_USERNAME", "密码不能包含用户名");
		}
	}

	/** 密码与当前相同 → 400 PASSWORD_SAME_AS_OLD（bcrypt 比对现有 hash） */
	public static void assertNotSameAsCurrent(String password, String currentHash, PasswordEncoder encoder) {
		if (currentHash != null && encoder.matches(password, currentHash)) {
			throw new BusinessException(400, "PASSWORD_SAME_AS_OLD", "新密码不能与当前密码相同");
		}
	}

	/** 格式兜底校验：Bean Validation 之外的服务端双保险 → 400 VALIDATION_ERROR */
	public static void assertFormatValid(String password) {
		if (!formatValid(password)) {
			throw BusinessException.validation();
		}
	}
}
