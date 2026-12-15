package cc.betteradmin.security;

import java.nio.charset.StandardCharsets;
import java.util.List;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.Ordered;
import org.springframework.boot.web.servlet.FilterRegistrationBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.MediaType;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.security.web.util.matcher.RequestMatcher;
import org.springframework.web.method.HandlerMethod;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import cc.betteradmin.auth.AuthService;
import cc.betteradmin.common.ApiError;
import cc.betteradmin.common.ApiLoggingInterceptor;
import cc.betteradmin.common.BodySizeFilter;
import cc.betteradmin.common.CorsFilter;
import cc.betteradmin.common.DemoModeFilter;
import cc.betteradmin.common.JsonBodyCaptureFilter;
import cc.betteradmin.common.RateLimitFilter;
import cc.betteradmin.common.SecurityHeadersFilter;
import cc.betteradmin.common.TrailingSlashFilter;
import cc.betteradmin.config.EnvConfig;
import cc.betteradmin.logs.LogsWriter;

/**
 * 无状态安全配置——对应 Nest 的 passport jwt + 全局守卫装配：
 * JWT 资源服务器形态（自写过滤器保持与 Nest 逐字段一致的错误体），无会话、CSRF 关闭
 * （与 Nest 同为纯 token 认证）、CORS 白名单与凭据同 Nest、方法级鉴权 B2 起按需启用。
 *
 * 过滤器分层：安全头 / 请求体上限走 servlet 层（先于 security chain，对应 Nest 的
 * express 中间件层）；演示守卫 → 限流 → JWT 认证走 security chain 内部（对齐 Nest
 * 的「全局守卫先于路由级 AuthGuard」）；API 访问日志挂在认证之后（能取到用户）。
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

	/** 401 统一响应体：与 Nest 全局过滤器对 401 的归一口径一致（code=UNAUTHORIZED）。 */
	static final ApiError UNAUTHORIZED_BODY = ApiError.UNAUTHORIZED;

	private final EnvConfig env;
	private final JwtService jwtService;
	private final AuthService authService;
	private final LogsWriter logsWriter;
	private final ObjectProvider<RequestMappingHandlerMapping> handlerMappingProvider;

	public SecurityConfig(EnvConfig env, JwtService jwtService, AuthService authService, LogsWriter logsWriter,
			ObjectProvider<RequestMappingHandlerMapping> handlerMappingProvider) {
		this.env = env;
		this.jwtService = jwtService;
		this.authService = authService;
		this.logsWriter = logsWriter;
		this.handlerMappingProvider = handlerMappingProvider;
	}

	/**
	 * 无令牌请求是否命中了已知控制器路由（验收差异 6.2）：Nest 中未匹配的路由直接 404，
	 * 不会被任何守卫拦成 401；因此认证入口点需区分「已知受保护路由（401）」与
	 * 「未匹配路由（404）」。判断依赖 MVC 的 RequestMappingHandlerMapping（已配置
	 * 大小写不敏感，尾斜杠由 TrailingSlashFilter 在安全链之前规范化），仅 HandlerMethod 视为已知路由。
	 */
	private boolean matchesControllerRoute(jakarta.servlet.http.HttpServletRequest request) {
		RequestMappingHandlerMapping mapping = handlerMappingProvider.getIfAvailable();
		if (mapping == null) {
			return true; // 无法判定时保守按已知路由处理（保持 401）
		}
		try {
			var chain = mapping.getHandler(request);
			return chain != null && chain.getHandler() instanceof HandlerMethod;
		} catch (Exception e) {
			return false;
		}
	}

	/** servlet 层过滤器不能重复注册（security chain 内已挂的会被 Boot 再注册一次）。 */
	private static <T extends jakarta.servlet.Filter> FilterRegistrationBean<T> chainOnly(T filter) {
		FilterRegistrationBean<T> registration = new FilterRegistrationBean<>(filter);
		registration.setEnabled(false);
		return registration;
	}

	@Bean
	public JwtAuthFilter jwtAuthFilter() {
		return new JwtAuthFilter(jwtService, authService);
	}

	@Bean
	public DemoModeFilter demoModeFilter() {
		return new DemoModeFilter(env);
	}

	@Bean
	public RateLimitFilter rateLimitFilter() {
		return new RateLimitFilter(env);
	}

	@Bean
	public SecurityHeadersFilter securityHeadersFilter() {
		return new SecurityHeadersFilter(env);
	}

	@Bean
	public BodySizeFilter bodySizeFilter() {
		return new BodySizeFilter();
	}

	/** 尾斜杠宽松：必须早于 Spring Security 与所有自定义过滤器（验收差异 3.6）。 */
	@Bean
	public FilterRegistrationBean<TrailingSlashFilter> trailingSlashRegistration() {
		FilterRegistrationBean<TrailingSlashFilter> registration =
				new FilterRegistrationBean<>(new TrailingSlashFilter());
		registration.setOrder(Ordered.HIGHEST_PRECEDENCE);
		return registration;
	}

	/** CORS 必须先于安全头 / 演示守卫 / 限流 / 认证（对齐 Nest Express cors 中间件位置）。 */
	@Bean
	public FilterRegistrationBean<CorsFilter> corsRegistration() {
		FilterRegistrationBean<CorsFilter> registration = new FilterRegistrationBean<>(new CorsFilter(env));
		registration.setOrder(-300);
		return registration;
	}

	@Bean
	public FilterRegistrationBean<SecurityHeadersFilter> securityHeadersRegistration() {
		FilterRegistrationBean<SecurityHeadersFilter> registration =
				new FilterRegistrationBean<>(securityHeadersFilter());
		registration.setOrder(-200);
		return registration;
	}

	@Bean
	public FilterRegistrationBean<BodySizeFilter> bodySizeRegistration() {
		FilterRegistrationBean<BodySizeFilter> registration = new FilterRegistrationBean<>(bodySizeFilter());
		registration.setOrder(-150);
		return registration;
	}

	/** 需要「字段是否缺省」语义的 PUT 路由缓存请求体（见 RequestBodies）。 */
	@Bean
	public FilterRegistrationBean<JsonBodyCaptureFilter> jsonBodyCaptureRegistration() {
		FilterRegistrationBean<JsonBodyCaptureFilter> registration =
				new FilterRegistrationBean<>(new JsonBodyCaptureFilter());
		registration.setOrder(-140);
		return registration;
	}

	@Bean
	public FilterRegistrationBean<JwtAuthFilter> jwtAuthChainOnly() {
		return chainOnly(jwtAuthFilter());
	}

	@Bean
	public FilterRegistrationBean<DemoModeFilter> demoModeChainOnly() {
		return chainOnly(demoModeFilter());
	}

	@Bean
	public FilterRegistrationBean<RateLimitFilter> rateLimitChainOnly() {
		return chainOnly(rateLimitFilter());
	}

	/** 免鉴权口大小写不敏感匹配（路由宽松对齐 Express；配合 PathPatternParser 大小写不敏感）。 */
	private static RequestMatcher permitAllMatcher() {
		String[] permitPaths = {"/auth/login", "/auth/demo-login", "/auth/refresh", "/health"};
		return request -> {
			String uri = request.getRequestURI();
			String contextPath = request.getContextPath();
			String path = (contextPath != null && !contextPath.isEmpty() && uri.startsWith(contextPath))
					? uri.substring(contextPath.length())
					: uri;
			for (String permit : permitPaths) {
				if (permit.equalsIgnoreCase(path)) {
					return true;
				}
			}
			return false;
		};
	}

	@Bean
	public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
		http
				.csrf(csrf -> csrf.disable())
				.sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
				// 关闭 Spring Security 默认缓存头并统一 frameOptions，避免覆盖自定义安全头（4.6）
				.headers(headers -> headers
						.cacheControl(cache -> cache.disable())
						.frameOptions(frame -> frame.sameOrigin()))
				.authorizeHttpRequests(auth -> auth
						// 免鉴权口（Nest：login / demo-login / refresh 无守卫；health 零依赖探针）
						.requestMatchers(permitAllMatcher()).permitAll()
						.anyRequest().authenticated())
					.exceptionHandling(eh -> eh
							.authenticationEntryPoint((request, response, ex) -> {
								// 安全入口点拒绝不写 api 日志（对齐 Nest 守卫先于拦截器）
								request.setAttribute(ApiLoggingInterceptor.SKIP_ATTRIBUTE, Boolean.TRUE);
								// 未匹配路由（6.2）：Nest 中不走任何守卫，直接 404；已知受保护路由才 401
								if (!matchesControllerRoute(request)) {
									logsWriter.recordError(request, 404, "NOT_FOUND", "接口不存在", null);
									response.setStatus(404);
									response.setContentType(MediaType.APPLICATION_JSON_VALUE);
									response.setCharacterEncoding(StandardCharsets.UTF_8.name());
									response.getWriter().write("{\"code\":\"NOT_FOUND\",\"message\":\"接口不存在\"}");
									return;
								}
								// 401 带 Authorization（无效令牌）写 error 日志；无 Authorization 不写
								logsWriter.recordError(request, 401, UNAUTHORIZED_BODY.code(), UNAUTHORIZED_BODY.message(), null);
								response.setStatus(401);
								response.setContentType(MediaType.APPLICATION_JSON_VALUE);
								response.setCharacterEncoding(StandardCharsets.UTF_8.name());
								response.getWriter().write("{\"code\":\"" + UNAUTHORIZED_BODY.code()
										+ "\",\"message\":\"" + UNAUTHORIZED_BODY.message() + "\"}");
							})
						// @PreAuthorize 拒绝（权限位不足）：403 FORBIDDEN，与 Nest 的 PermissionsGuard 一致
						.accessDeniedHandler((request, response, ex) -> {
							request.setAttribute(ApiLoggingInterceptor.SKIP_ATTRIBUTE, Boolean.TRUE);
							logsWriter.recordError(request, 403, "FORBIDDEN", "无权限", null);
							response.setStatus(403);
							response.setContentType(MediaType.APPLICATION_JSON_VALUE);
							response.setCharacterEncoding(StandardCharsets.UTF_8.name());
							response.getWriter().write("{\"code\":\"FORBIDDEN\",\"message\":\"无权限\"}");
						}))
				// 演示守卫先于限流与认证：未登录的写请求同样被拦为 DEMO_READONLY 而非 401
				.addFilterBefore(demoModeFilter(), UsernamePasswordAuthenticationFilter.class)
				.addFilterBefore(rateLimitFilter(), DemoModeFilter.class)
				.addFilterBefore(jwtAuthFilter(), RateLimitFilter.class);
		return http.build();
	}

	/** bcrypt 成本 10：与 Nest（usersCreate / account 改密）一致，双向校验已由 B0 互认固化。 */
	@Bean
	public PasswordEncoder passwordEncoder() {
		return new BCryptPasswordEncoder(10);
	}
}
