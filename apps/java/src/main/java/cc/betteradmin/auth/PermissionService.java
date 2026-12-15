package cc.betteradmin.auth;

import org.springframework.stereotype.Service;

import cc.betteradmin.common.Permissions;
import cc.betteradmin.common.OperatorContexts;
import cc.betteradmin.model.AuthUser;

/**
 * 方法级权限位校验 bean（SpEL 里以 @perm.has('ADD') 使用）——对应 Nest 的
 * PermissionsGuard：读当前认证用户的聚合权限位做 & 校验；super_admin 全量位
 * （内部 -1 与对外 2^63-1 两种表示）直接放行；未知位名按 Nest 口径抛 403。
 *
 * 未认证请求在过滤器链 anyRequest().authenticated() 已被 401 拦截，到达这里
 * 必然有 AuthUser 主体（principal 由 JwtAuthFilter 装载）。
 */
@Service("perm")
public class PermissionService {

	public boolean has(String... bitNames) {
		AuthUser user = OperatorContexts.currentUser();
		long userBits = Long.parseLong(user.getPermissions());
		if (userBits == Permissions.SUPER_ADMIN_BITS || userBits == Permissions.SUPER_ADMIN_BITS_POSITIVE) {
			return true;
		}
		for (String bitName : bitNames) {
			Permissions.PermissionMeta meta = findMeta(bitName);
			if (meta == null) {
				return false;
			}
			if (!Permissions.hasPermission(userBits, meta.bits())) {
				return false;
			}
		}
		return true;
	}

	private static Permissions.PermissionMeta findMeta(String name) {
		for (Permissions.PermissionMeta meta : Permissions.ALL) {
			if (meta.value().equals(name)) {
				return meta;
			}
		}
		return null;
	}
}
