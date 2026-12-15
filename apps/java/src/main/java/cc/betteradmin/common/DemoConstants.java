package cc.betteradmin.common;

/**
 * 演示模式（Phase 0）共享常量——与 Nest 的 db/demo.constants.ts 同一真源：
 * demo-login 端点与日志清理布景共用，避免角色 code 在服务端与脚本间漂移。
 */
public final class DemoConstants {

	/** 「系统管理员」演示角色 code：快捷登录 admin 池唯一来源 */
	public static final String DEMO_ADMIN_ROLE_CODE = "sys_admin";

	/** 其余四个演示角色 code（快捷登录 random 池两级随机的候选角色） */
	public static final String[] DEMO_RANDOM_ROLE_CODES = {
			"dept_manager", "hr_specialist", "employee", "guest"
	};

	/** 快捷登录 random 池排除的角色：super_admin 永不进任何快捷池，admin 单独成池 */
	public static final String[] DEMO_RANDOM_EXCLUDED_ROLE_CODES = {
			"super_admin", DEMO_ADMIN_ROLE_CODE
	};

	/** faker 布景日志标记键：logs.detail[KEY]=true 的日志由清理任务跳过（永久布景） */
	public static final String DEMO_SEED_LOG_DETAIL_KEY = "seed";

	private DemoConstants() {
	}
}
