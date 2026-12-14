package cc.betteradmin.common;

import java.sql.SQLException;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.dao.DataAccessException;

/**
 * PostgreSQL 唯一约束 / 外键冲突 → 业务码映射——对应 Nest 各服务的
 * handleWriteError / handleUniqueError（从 PSQLException 取约束名映射）。
 *
 * 与 Nest 一致：唯一索引约束名包含列名片段即命中（users_username_unique_active
 * 等 6 个部分唯一索引都是 <表>_<列>_unique[_active] 形态）；外键按完整约束名匹配。
 * 未识别的约束原样上抛（500）。
 */
public final class PgErrors {

	private static final Pattern CONSTRAINT_IN_DETAIL =
			Pattern.compile("约束\\s+[\"']?([a-zA-Z0-9_]+)[\"']?|constraint [\"']?([a-zA-Z0-9_]+)[\"']?");

	private PgErrors() {
	}

	/** 从 DataAccessException 链上提取 PSQLException 的约束名（取不到返回空串）。 */
	public static String constraintName(Throwable err) {
		Throwable cur = err;
		while (cur != null) {
			if (cur instanceof org.postgresql.util.PSQLException pgEx) {
				var sem = pgEx.getServerErrorMessage();
				if (sem != null && sem.getConstraint() != null) {
					return sem.getConstraint();
				}
				Matcher m = CONSTRAINT_IN_DETAIL.matcher(String.valueOf(pgEx.getMessage()));
				if (m.find()) {
					return m.group(1) != null ? m.group(1) : m.group(2);
				}
			}
			cur = cur.getCause();
		}
		return "";
	}

	public static boolean hasConstraint(Throwable err, String fragment) {
		return constraintName(err).contains(fragment);
	}

	/** DataAccessException 的 message 里是否残留驱动级约束线索（jOOQ 直译场景兜底）。 */
	public static boolean messageHasConstraint(DataAccessException err, String fragment) {
		return err.getMostSpecificCause().getMessage() != null
				&& err.getMostSpecificCause().getMessage().contains(fragment);
	}

	/** 用户写入错误映射（users.service.handleWriteError）：角色外键 / 用户名 / 邮箱。 */
	public static BusinessException translateUserWrite(Throwable err) {
		if (hasConstraint(err, "user_roles_role_id_roles_id_fk") || hasConstraint(err, "user_posts")) {
			return new BusinessException(400, "VALIDATION_ERROR", "角色不存在或已停用");
		}
		if (hasConstraint(err, "username")) {
			return new BusinessException(409, "USERNAME_EXISTS", "用户名已存在");
		}
		if (hasConstraint(err, "email")) {
			return new BusinessException(409, "EMAIL_EXISTS", "邮箱已存在");
		}
		return null;
	}

	/** 角色写入错误映射（roles.service.handleUniqueError）：code / name。 */
	public static BusinessException translateRoleWrite(Throwable err) {
		if (hasConstraint(err, "code")) {
			return new BusinessException(409, "ROLE_CODE_EXISTS", "角色 code 已存在");
		}
		if (hasConstraint(err, "name")) {
			return new BusinessException(409, "ROLE_NAME_EXISTS", "角色名称已存在");
		}
		return null;
	}

	/** 菜单写入错误映射（menus.service.handleWriteError）：to 唯一 / 父级外键。 */
	public static BusinessException translateMenuWrite(Throwable err, boolean parentAsNotFound) {
		if (hasConstraint(err, "menus_to_unique")) {
			return new BusinessException(409, "MENU_TO_EXISTS", "路由路径已存在");
		}
		if (hasConstraint(err, "menus_parent_id_menus_id_fk")) {
			return parentAsNotFound
					? new BusinessException(404, "MENU_NOT_FOUND", "父菜单不存在")
					: new BusinessException(400, "MENU_PARENT_INVALID", "父菜单不存在");
		}
		return null;
	}

	/** 字典写入错误映射（dict.service.handleUniqueError）：类型 code / 项 value / 项 label。 */
	public static BusinessException translateDictWrite(Throwable err) {
		if (hasConstraint(err, "dict_types_code_unique")) {
			return new BusinessException(409, "DICT_TYPE_CODE_EXISTS", "字典类型 code 已存在");
		}
		if (hasConstraint(err, "dict_items_type_value_unique")) {
			return new BusinessException(409, "DICT_ITEM_VALUE_EXISTS", "该字典类型下 value 已存在");
		}
		if (hasConstraint(err, "dict_items_type_label_unique")) {
			return new BusinessException(409, "DICT_ITEM_LABEL_EXISTS", "该字典类型下 label 已存在");
		}
		return null;
	}

	/** 组织写入错误映射（depts.service.handleUniqueError）：name / code（未删除间唯一）。 */
	public static BusinessException translateDeptWrite(Throwable err) {
		if (hasConstraint(err, "depts_name_unique")) {
			return new BusinessException(409, "DEPT_NAME_EXISTS", "组织名称已存在");
		}
		if (hasConstraint(err, "depts_code_unique")) {
			return new BusinessException(409, "DEPT_CODE_EXISTS", "组织编码已存在");
		}
		return null;
	}

	/** 岗位写入错误映射（posts.service.handleUniqueError）：同一组织下岗位名称唯一。 */
	public static BusinessException translatePostWrite(Throwable err) {
		if (hasConstraint(err, "posts_dept_name_unique")) {
			return new BusinessException(409, "POST_NAME_EXISTS", "该组织下岗位名称已存在");
		}
		return null;
	}
}
