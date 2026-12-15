package cc.betteradmin.security;

import java.nio.charset.StandardCharsets;
import java.util.List;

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
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import cc.betteradmin.auth.AuthService;
import cc.betteradmin.common.ApiError;
import cc.betteradmin.common.ApiLoggingFilter;
import cc.betteradmin.common.BodySizeFilter;
import cc.betteradmin.common.DemoModeFilter;
import cc.betteradmin.common.JsonBodyCaptureFilter;
import cc.betteradmin.common.RateLimitFilter;
import cc.betteradmin.common.SecurityHeadersFilter;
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

	public SecurityConfig(EnvConfig env, JwtService jwtService, AuthService authService, LogsWriter logsWriter) {
		this.env = env;
		this.jwtService = jwtService;
		this.authService = authService;
		this.logsWriter = logsWriter;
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

	@Bean
	public ApiLoggingFilter apiLoggingFilter() {
		return new ApiLoggingFilter(logsWriter);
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

	@Bean
	public FilterRegistrationBean<ApiLoggingFilter> apiLoggingChainOnly() {
		return chainOnly(apiLoggingFilter());
	}

	@Bean
	public SecurityFilterChain filterChain(HttpSecurity http) throws Exception {
		http
				.csrf(csrf -> csrf.disable())
				.cors(cors -> cors.configurationSource(corsConfigurationSource()))
				.sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
				.authorizeHttpRequests(auth -> auth
						// 免鉴权口（Nest：login / demo-login / refresh 无守卫；health 零依赖探针）
						.requestMatchers("/auth/login", "/auth/demo-login", "/auth/refresh", "/health").permitAll()
						.anyRequest().authenticated())
				.exceptionHandling(eh -> eh
						.authenticationEntryPoint((request, response, ex) -> {
							response.setStatus(401);
							response.setContentType(MediaType.APPLICATION_JSON_VALUE);
							response.setCharacterEncoding(StandardCharsets.UTF_8.name());
							response.getWriter().write("{\"code\":\"" + UNAUTHORIZED_BODY.code()
									+ "\",\"message\":\"" + UNAUTHORIZED_BODY.message() + "\"}");
						})
						// @PreAuthorize 拒绝（权限位不足）：403 FORBIDDEN，与 Nest 的 PermissionsGuard 一致
						.accessDeniedHandler((request, response, ex) -> {
							response.setStatus(403);
							response.setContentType(MediaType.APPLICATION_JSON_VALUE);
							response.setCharacterEncoding(StandardCharsets.UTF_8.name());
							response.getWriter().write("{\"code\":\"FORBIDDEN\",\"message\":\"无权限\"}");
						}))
				// 演示守卫先于限流与认证：未登录的写请求同样被拦为 DEMO_READONLY 而非 401
				.addFilterBefore(demoModeFilter(), UsernamePasswordAuthenticationFilter.class)
				.addFilterBefore(rateLimitFilter(), DemoModeFilter.class)
				.addFilterBefore(jwtAuthFilter(), RateLimitFilter.class)
				.addFilterAfter(apiLoggingFilter(), JwtAuthFilter.class);
		return http.build();
	}

	@Bean
	public CorsConfigurationSource corsConfigurationSource() {
		CorsConfiguration config = new CorsConfiguration();
		config.setAllowedOrigins(env.corsOrigins());
		config.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"));
		config.setAllowCredentials(true);
		UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
		source.registerCorsConfiguration("/**", config);
		return source;
	}

	/** bcrypt 成本 10：与 Nest（usersCreate / account 改密）一致，双向校验已由 B0 互认固化。 */
	@Bean
	public PasswordEncoder passwordEncoder() {
		return new BCryptPasswordEncoder(10);
	}
}
