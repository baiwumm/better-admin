/** 项目级业务常量（跨模块共用的字面量统一收敛于此，禁止散落硬编码）。 */

/** 系统内置超级管理员角色 code（角色页按钮门控 / 表单锁定 / 授权抽屉保护统一引用）。 */
export const SUPER_ADMIN_ROLE_CODE = "super_admin";

/** 系统内置管理员用户名（用户写操作保护统一引用）。 */
export const BUILTIN_ADMIN_USERNAME = "admin";

/**
 * i18n 键格式校验正则（点分隔，如 dict.user_status.enabled）。
 * - 必须以字母开头
 * - 各段允许字母、数字、下划线
 * - 至少包含一个点号（两级以上）
 */
export const I18N_KEY_PATTERN = /^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$/;

/**
 * 字典类型 code 格式校验正则。
 * - 必须以字母开头
 * - 允许字母、数字、下划线、中划线
 */
export const DICT_TYPE_CODE_PATTERN = /^[A-Za-z][A-Za-z0-9_-]*$/;

/**
 * 常规邮箱格式校验正则（server 端兜底，与 nest @IsEmail 的常规覆盖面一致；
 * 前端表单用 zod 内建 email 校验）。users 创建/编辑与账户改邮箱共用。
 */
export const EMAIL_PATTERN =
  /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
