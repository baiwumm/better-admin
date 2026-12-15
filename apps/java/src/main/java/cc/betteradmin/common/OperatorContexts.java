package cc.betteradmin.common;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import cc.betteradmin.model.AuthUser;

/**
 * 操作者上下文：从 SecurityContext 取当前认证用户的 AuthUser（与 Nest 的
 * req.user 同源）。写操作日志的 operatorId、SELF 保护比对共用。
 */
public final class OperatorContexts {

	private OperatorContexts() {
	}

	public static AuthUser currentUser() {
		Authentication auth = SecurityContextHolder.getContext().getAuthentication();
		if (auth != null && auth.getPrincipal() instanceof AuthUser user) {
			return user;
		}
		return null;
	}

	/** 当前操作者 id；未认证返回 null（与 Nest 的 operatorId(req) ?? null 一致）。 */
	public static String currentUserId() {
		AuthUser user = currentUser();
		return user == null ? null : user.getId();
	}
}
