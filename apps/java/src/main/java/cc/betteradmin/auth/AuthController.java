package cc.betteradmin.auth;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import cc.betteradmin.api.AuthApi;
import cc.betteradmin.common.BusinessException;
import cc.betteradmin.model.AuthLogin200Response;
import cc.betteradmin.model.AuthMe200Response;
import cc.betteradmin.model.AuthRefresh200Response;
import cc.betteradmin.model.DemoLoginRequest;
import cc.betteradmin.model.LoginRequest;
import cc.betteradmin.model.LogoutRequest;
import cc.betteradmin.model.RefreshRequest;
import cc.betteradmin.auth.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;

/**
 * 认证控制器——实现契约生成的 AuthApi 接口（「缺一个操作就是编译错误」）。
 * 行为与 Nest 的 auth.controller.ts 逐条对齐：login / demo-login / refresh 200、
 * logout 204 空体、me 走 JWT 认证；限流与演示守卫由过滤器链承担（Nest 为类级守卫）。
 *
 * 生成接口的方法签名不含 HttpServletRequest（IP / UA 由服务端从 RequestContextHolder
 * 取当前请求，与 Nest 的 @Req() 等价）。
 */
@RestController
public class AuthController implements AuthApi {

	private final AuthService authService;

	public AuthController(AuthService authService) {
		this.authService = authService;
	}

	private static HttpServletRequest currentRequest() {
		var attrs = RequestContextHolder.getRequestAttributes();
		if (attrs instanceof ServletRequestAttributes servletAttrs) {
			return servletAttrs.getRequest();
		}
		throw new IllegalStateException("无当前请求上下文");
	}

	@Override
	public ResponseEntity<AuthLogin200Response> authLogin(@Valid LoginRequest loginRequest) {
		// 与 Nest 的 LoginDto 同口径：username 先 trim 再判空（class-transformer 的
		// trimTransform 在校验之前执行），password 只判空不 trim
		if (loginRequest == null || loginRequest.getUsername() == null
				|| loginRequest.getPassword() == null) {
			throw BusinessException.validation();
		}
		String username = loginRequest.getUsername().trim();
		if (username.isEmpty() || loginRequest.getPassword().isEmpty()) {
			throw BusinessException.validation();
		}
		var result = authService.login(username, loginRequest.getPassword(),
				loginRequest.getRememberMe(), currentRequest());
		return ResponseEntity.ok(new AuthLogin200Response().data(
				new cc.betteradmin.model.LoginResponse()
						.accessToken(result.accessToken())
						.refreshToken(result.refreshToken())
						.user(result.user())));
	}

	@Override
	public ResponseEntity<AuthLogin200Response> authDemoLogin(@Valid DemoLoginRequest demoLoginRequest) {
		if (demoLoginRequest == null || demoLoginRequest.getKind() == null) {
			throw BusinessException.validation();
		}
		var result = authService.demoLogin(demoLoginRequest.getKind().getValue(), currentRequest());
		return ResponseEntity.ok(new AuthLogin200Response().data(
				new cc.betteradmin.model.LoginResponse()
						.accessToken(result.accessToken())
						.refreshToken(result.refreshToken())
						.user(result.user())));
	}

	@Override
	public ResponseEntity<AuthRefresh200Response> authRefresh(@Valid RefreshRequest refreshRequest) {
		if (refreshRequest == null || refreshRequest.getRefreshToken() == null
				|| refreshRequest.getRefreshToken().isBlank()) {
			throw BusinessException.validation();
		}
		var result = authService.refresh(refreshRequest.getRefreshToken(), currentRequest());
		return ResponseEntity.ok(new AuthRefresh200Response().data(
				new cc.betteradmin.model.RefreshResponse()
						.accessToken(result.accessToken())
						.refreshToken(result.refreshToken())));
	}

	@Override
	public ResponseEntity<Void> authLogout(@Valid LogoutRequest logoutRequest) {
		var authentication = org.springframework.security.core.context.SecurityContextHolder
				.getContext().getAuthentication();
		if (authentication == null || !(authentication.getPrincipal() instanceof cc.betteradmin.model.AuthUser user)) {
			// 理论上不达：Spring Security 授权层已拦截未认证请求
			throw BusinessException.unauthorized();
		}
		authService.logout(user, logoutRequest == null ? null : logoutRequest.getRefreshToken(), currentRequest());
		return ResponseEntity.noContent().build();
	}

	@Override
	public ResponseEntity<AuthMe200Response> authMe() {
		var authentication = org.springframework.security.core.context.SecurityContextHolder
				.getContext().getAuthentication();
		if (authentication == null || !(authentication.getPrincipal() instanceof cc.betteradmin.model.AuthUser user)) {
			throw BusinessException.unauthorized();
		}
		return ResponseEntity.ok(new AuthMe200Response().data(user));
	}
}
