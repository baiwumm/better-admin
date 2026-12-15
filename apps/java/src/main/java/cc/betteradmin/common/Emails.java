package cc.betteradmin.common;

import java.util.regex.Pattern;

/**
 * 邮箱格式校验——对齐 Nest 的 class-validator @IsEmail（validator.js 默认口径：
 * 要求域名含点分 TLD，拒绝 a@b / user@localhost；Hibernate @Email 过于宽松）。
 */
public final class Emails {

	private static final Pattern BASIC = Pattern.compile("^[^\\s@]+@[^\\s@]+$");
	private static final Pattern LABEL = Pattern.compile("^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$");
	private static final Pattern TLD = Pattern.compile("^[A-Za-z]{2,}$");

	private Emails() {
	}

	public static boolean isValid(String email) {
		if (email == null || email.length() > 254 || !BASIC.matcher(email).matches()) {
			return false;
		}
		int at = email.lastIndexOf('@');
		String local = email.substring(0, at);
		String domain = email.substring(at + 1);
		if (local.isEmpty() || local.length() > 64 || local.startsWith(".") || local.endsWith(".")
				|| local.contains("..")) {
			return false;
		}
		String[] labels = domain.split("\\.", -1);
		if (labels.length < 2) {
			return false;
		}
		for (String label : labels) {
			if (!LABEL.matcher(label).matches()) {
				return false;
			}
		}
		return TLD.matcher(labels[labels.length - 1]).matches();
	}

	public static void assertValid(String email) {
		if (!isValid(email)) {
			throw BusinessException.validation();
		}
	}
}
