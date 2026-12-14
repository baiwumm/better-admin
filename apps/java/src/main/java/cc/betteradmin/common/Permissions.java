package cc.betteradmin.common;

/**
 * 权限点枚举（位掩码方案）——与 Nest 的 db/schema/permissions.enum.ts 同一套位定义。
 *
 * 每个操作占一个 bit（1 << n），前后端共用同一套位做 & 校验。超级管理员全量位
 * 为全 1 掩码：库内有符号 bigint 视角 -1，正数视角 2^63-1（对外 JSON 传输统一正数，
 * 避免前端 BigInt/位运算歧义）。hasPermission 识别两种全量位表示。
 */
public final class Permissions {

	public record PermissionMeta(String value, String label, long bits, String icon) {
	}

	public static final PermissionMeta SEARCH = new PermissionMeta("SEARCH", "search", 1L, "search");
	public static final PermissionMeta ADD = new PermissionMeta("ADD", "add", 1L << 1, "plus");
	public static final PermissionMeta EDIT = new PermissionMeta("EDIT", "edit", 1L << 2, "pencil-line");
	public static final PermissionMeta DELETE = new PermissionMeta("DELETE", "delete", 1L << 3, "trash-2");
	public static final PermissionMeta BATCH_DELETE = new PermissionMeta("BATCH_DELETE", "batchDelete", 1L << 4, "list-x");
	public static final PermissionMeta ADD_CHILD = new PermissionMeta("ADD_CHILD", "addChild", 1L << 5, "git-branch-plus");
	public static final PermissionMeta RESET = new PermissionMeta("RESET", "reset", 1L << 6, "rotate-ccw");
	public static final PermissionMeta RESET_PASSWORD = new PermissionMeta("RESET_PASSWORD", "resetPassword", 1L << 7, "key-round");
	public static final PermissionMeta GRANT = new PermissionMeta("GRANT", "grant", 1L << 8, "shield-check");
	// 与 Nest 的差异点（对齐清单第 5 项）：/permissions 下发的 EXPORT label 是中文「导出」，
	// 其余权限点 label 是英文键名——这是契约测试显式登记的现存差异，Java 以 Nest 为准
	public static final PermissionMeta EXPORT = new PermissionMeta("EXPORT", "导出", 1L << 9, "download");

	public static final PermissionMeta[] ALL = {
			SEARCH, ADD, EDIT, DELETE, BATCH_DELETE, ADD_CHILD, RESET, RESET_PASSWORD, GRANT, EXPORT
	};

	/** 所有合法权限位的 OR 聚合（roles / menus 共用的位掩码校验真源）。 */
	public static final long ALL_PERMISSION_BITS;

	/** 超级管理员全量位（库内有符号表示：-1）。 */
	public static final long SUPER_ADMIN_BITS = -1L;

	/** 超级管理员全量位的正数表示（2^63 - 1），对外 JSON 传输统一使用该值。 */
	public static final long SUPER_ADMIN_BITS_POSITIVE = Long.MAX_VALUE;

	/** 系统内置超级管理员角色 code（seed 与服务端保护逻辑统一引用，禁止散落字面量）。 */
	public static final String SUPER_ADMIN_ROLE_CODE = "super_admin";

	static {
		long acc = 0L;
		for (PermissionMeta p : ALL) {
			acc |= p.bits;
		}
		ALL_PERMISSION_BITS = acc;
	}

	private Permissions() {
	}

	/**
	 * 将有符号位归一化为正数表示：仅对负数（全量位 -1）映射为 2^63-1，其余原样返回。
	 * 用于对外输出（auth/me、menus.userPermissions、roles/:id/menus）。
	 */
	public static long normalizeBits(long bits) {
		return bits < 0 ? bits & SUPER_ADMIN_BITS_POSITIVE : bits;
	}

	/** 判定用户是否拥有某权限位（两种全量位表示均视为全量）。 */
	public static boolean hasPermission(long userBits, long requiredBit) {
		if (userBits == SUPER_ADMIN_BITS || userBits == SUPER_ADMIN_BITS_POSITIVE) {
			return true;
		}
		return (userBits & requiredBit) != 0L;
	}
}
