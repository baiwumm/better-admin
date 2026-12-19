package cc.betteradmin.auth;

import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.HexFormat;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ThreadLocalRandom;

import org.jooq.DSLContext;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import cc.betteradmin.common.ApiError;
import cc.betteradmin.common.BusinessException;
import cc.betteradmin.common.ClientIpResolver;
import cc.betteradmin.common.DemoConstants;
import cc.betteradmin.common.Ids;
import cc.betteradmin.common.Permissions;
import cc.betteradmin.security.JwtService;
import cc.betteradmin.config.EnvConfig;
import cc.betteradmin.jooq.tables.RefreshTokens;
import cc.betteradmin.jooq.tables.RoleMenus;
import cc.betteradmin.jooq.tables.Roles;
import cc.betteradmin.jooq.tables.UserRoles;
import cc.betteradmin.jooq.tables.Users;
import cc.betteradmin.logs.LogsWriter;
import cc.betteradmin.model.AuthUser;
import jakarta.servlet.http.HttpServletRequest;

/**
 * 认证领域服务——与 Nest 的 auth.service.ts 同逻辑（登录 / 演示快捷登录 / 刷新轮换 /
 * 登出 / 用户视图加载）。与 B0 的 TokenInteropTest 互为约束：令牌载荷、bcrypt 成本、
 * SHA-256 托管摘要三件事跨端一致（共用同一个数据库）。
 */
@Service
public class AuthService {

	private static final Users USERS = Users.USERS;
	private static final UserRoles USER_ROLES = UserRoles.USER_ROLES;
	private static final RoleMenus ROLE_MENUS = RoleMenus.ROLE_MENUS;
	private static final Roles ROLES = Roles.ROLES;
	private static final RefreshTokens REFRESH_TOKENS = RefreshTokens.REFRESH_TOKENS;

	private final DSLContext dsl;
	private final EnvConfig env;
	private final JwtService jwtService;
	private final LogsWriter logsWriter;
	private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder(10);

	public AuthService(DSLContext dsl, EnvConfig env, JwtService jwtService, LogsWriter logsWriter) {
		this.dsl = dsl;
		this.env = env;
		this.jwtService = jwtService;
		this.logsWriter = logsWriter;
	}

	/* ------------------------------------------------------------------ */
	/* 用户视图                                                            */
	/* ------------------------------------------------------------------ */

	/**
	 * 聚合用户权限位：OR 其所有**启用**角色在 role_menus 上的授权位。
	 * super_admin 角色为 -1，OR 后仍为 -1（全量位）。停用角色不参与聚合（权限即时回收）。
	 * 行数极少（用户角色数 ≤ 几个），Java 侧 OR 与 SQL BIT_OR 等价且可移植。
	 */
	public long aggregatePermissions(String userId) {
		List<Long> rows = dsl.select(ROLE_MENUS.PERMISSIONS)
				.from(ROLE_MENUS)
				.join(USER_ROLES).on(ROLE_MENUS.ROLE_ID.eq(USER_ROLES.ROLE_ID))
				.join(ROLES).on(USER_ROLES.ROLE_ID.eq(ROLES.ID))
				.where(USER_ROLES.USER_ID.eq(userId).and(ROLES.ENABLED.eq(Boolean.TRUE)))
				.fetch(ROLE_MENUS.PERMISSIONS);
		long agg = 0L;
		for (Long bits : rows) {
			if (bits != null) {
				agg |= bits;
			}
		}
		return agg;
	}

	/**
	 * 按 id 加载用户视图（含角色 code 与聚合权限位）。expectedVer 非空时同时校验
	 * JWT 的 ver claim 与当前 token_version 一致（改密码 / 封禁后全端强制下线）。
	 */
	public AuthUser loadUserWithPermissions(String userId, Integer expectedVer) {
		var user = dsl.selectFrom(USERS)
				.where(USERS.ID.eq(userId).and(USERS.DELETED_AT.isNull()))
				.fetchOne();
		if (user == null || "disabled".equals(user.getStatus())) {
			return null;
		}
		if (!versionMatches(expectedVer, user.getTokenVersion())) {
			return null;
		}
		List<String> roleCodes = dsl.select(ROLES.CODE)
				.from(ROLES)
				.join(USER_ROLES).on(ROLES.ID.eq(USER_ROLES.ROLE_ID))
				.where(USER_ROLES.USER_ID.eq(userId).and(ROLES.ENABLED.eq(Boolean.TRUE)))
				.fetch(ROLES.CODE);
		long permissions = aggregatePermissions(userId);
		return buildUserView(user, roleCodes, permissions);
	}

	private static AuthUser buildUserView(cc.betteradmin.jooq.tables.records.UsersRecord user,
			List<String> roleCodes, long permissions) {
		AuthUser view = new AuthUser();
		view.setId(user.getId());
		view.setUsername(user.getUsername());
		view.setDisplayName(user.getDisplayName());
		view.setEmail(user.getEmail());
		view.setAvatar(user.getAvatar());
		view.setPhone(user.getPhone());
		view.setTags(user.getTags() == null ? List.of() : List.of(user.getTags()));
		view.setWebsite(user.getWebsite());
		view.setGithubUsername(user.getGithubUsername());
		view.xUsername(user.getXUsername());
		view.setRoles(roleCodes);
		view.setPermissions(Long.toString(Permissions.normalizeBits(permissions)));
		return view;
	}

	/* ------------------------------------------------------------------ */
	/* 登录                                                                */
	/* ------------------------------------------------------------------ */

	/** 校验用户名/密码；username 为部分唯一索引（deleted_at IS NULL），必须过滤软删除行。 */
	private record CredentialsRow(cc.betteradmin.jooq.tables.records.UsersRecord user) {
	}

	private cc.betteradmin.jooq.tables.records.UsersRecord validateCredentials(String username, String password) {
		var user = dsl.selectFrom(USERS)
				.where(USERS.USERNAME.eq(username).and(USERS.DELETED_AT.isNull()))
				.fetchOne();
		if (user == null || !encoder.matches(password, user.getPasswordHash())) {
			return null;
		}
		return user;
	}

	public static boolean versionMatches(Integer expectedVer, Integer actualVer) {
		// 数值比较（Integer.equals）：token_version 超过 127 后 ==/!= 比引用会误判
		return expectedVer == null || expectedVer.equals(actualVer);
	}

	public AuthLoginResult login(String username, String password, Boolean rememberMe,
			HttpServletRequest request) {
		// 与 Nest LoginDto 同口径：username trim 后判空；password 只拒绝 null / 空串，
		// 纯空白不是校验错误而是凭据不匹配（401 INVALID_CREDENTIALS）
		if (username == null || password == null || username.isBlank() || password.isEmpty()) {
			throw BusinessException.validation();
		}
		var user = validateCredentials(username.trim(), password);
		if (user == null) {
			throw new BusinessException(401, ApiError.INVALID_CREDENTIALS);
		}
		// 停用用户拒绝新登录；存量会话由停用时的 tokenVersion 递增踢下线
		if ("disabled".equals(user.getStatus())) {
			throw new BusinessException(401, ApiError.USER_DISABLED);
		}
		boolean remember = Boolean.TRUE.equals(rememberMe);
		return issueSession(user, remember, request, remember ? "login.success.remember" : "login.success");
	}

	/** 签发会话并落托管、最近登录时间、用户视图与登录日志（login 与 demo-login 共用）。 */
	private AuthLoginResult issueSession(cc.betteradmin.jooq.tables.records.UsersRecord user,
			boolean rememberMe, HttpServletRequest request, String logAction) {
		String accessToken = jwtService.signAccess(user.getId(), user.getUsername(), user.getTokenVersion());
		String refreshToken = jwtService.signRefresh(user.getId(), user.getUsername(), user.getTokenVersion(), rememberMe);
		storeRefreshToken(user.getId(), refreshToken);
		OffsetDateTime loginNow = OffsetDateTime.now();
		dsl.update(USERS).set(USERS.LAST_LOGIN_AT, loginNow).set(USERS.UPDATED_AT, loginNow)
				.where(USERS.ID.eq(user.getId())).execute();
		AuthUser view = loadUserWithPermissions(user.getId(), null);
		writeLoginLog(logAction, user.getId(), request);
		return new AuthLoginResult(accessToken, refreshToken, view);
	}

	public record AuthLoginResult(String accessToken, String refreshToken, AuthUser user) {
	}

	/* ------------------------------------------------------------------ */
	/* 演示快捷登录                                                        */
	/* ------------------------------------------------------------------ */

	/**
	 * 演示快捷登录：DEMO_MODE 关闭时 404；admin 池 = sys_admin 演示角色用户随机一人；
	 * random 池两级随机（先等概率选角色再选用户）；超管永不进任何快捷池。
	 */
	public AuthLoginResult demoLogin(String kind, HttpServletRequest request) {
		if (!env.demoMode()) {
			throw new BusinessException(404, ApiError.NOT_FOUND);
		}
		if (!"admin".equals(kind) && !"random".equals(kind)) {
			throw BusinessException.validation();
		}
		String picked = "admin".equals(kind)
				? pickDemoUser(List.of(DemoConstants.DEMO_ADMIN_ROLE_CODE))
				: pickRandomDemoUser();
		if (picked == null) {
			throw new BusinessException(404, ApiError.DEMO_USER_NOT_AVAILABLE);
		}
		var user = dsl.selectFrom(USERS).where(USERS.ID.eq(picked).and(USERS.DELETED_AT.isNull())).fetchOne();
		if (user == null) {
			// 选中与签发之间用户被删除的竞态：与池为空同口径处理
			throw new BusinessException(404, ApiError.DEMO_USER_NOT_AVAILABLE);
		}
		// 快捷登录统一短会话（不记住我），访客会话隔日自然过期
		return issueSession(user, false, request, "login.success.demo");
	}

	/** 演示池候选：指定角色内 enabled 角色的 active 未删除用户，排除绑定 super_admin 的用户。 */
	private List<String> listDemoUsers(List<String> roleCodes) {
		if (roleCodes.isEmpty()) {
			return List.of();
		}
		// super_admin 永不进池：候选直接排除任何绑定了 super_admin 的用户
		Set<String> exclude = new HashSet<>(dsl.select(USER_ROLES.USER_ID)
				.from(USER_ROLES)
				.join(ROLES).on(USER_ROLES.ROLE_ID.eq(ROLES.ID).and(ROLES.CODE.eq(Permissions.SUPER_ADMIN_ROLE_CODE)))
				.fetch(USER_ROLES.USER_ID));

		List<String> ids = dsl.select(USERS.ID)
				.from(USERS)
				.join(USER_ROLES).on(USER_ROLES.USER_ID.eq(USERS.ID))
				.join(ROLES).on(USER_ROLES.ROLE_ID.eq(ROLES.ID).and(ROLES.ENABLED.eq(Boolean.TRUE)))
				.where(ROLES.CODE.in(roleCodes)
						.and(USERS.STATUS.eq("active"))
						.and(USERS.DELETED_AT.isNull()))
				.groupBy(USERS.ID)
				.fetch(USERS.ID);
		List<String> result = new ArrayList<>();
		for (String id : ids) {
			if (!exclude.contains(id)) {
				result.add(id);
			}
		}
		return result;
	}

	/** random 池：先从其余演示角色（排除 super_admin 与 admin 池角色）等概率选一个。 */
	private String pickRandomDemoUser() {
		List<String> excluded = List.of(DemoConstants.DEMO_RANDOM_EXCLUDED_ROLE_CODES);
		List<String> roleCodes = new ArrayList<>(dsl.select(ROLES.CODE)
				.from(ROLES)
				.where(ROLES.ENABLED.eq(Boolean.TRUE).and(ROLES.CODE.notIn(excluded)))
				.fetch(ROLES.CODE));
		if (roleCodes.isEmpty()) {
			return null;
		}
		String roleCode = roleCodes.get(ThreadLocalRandom.current().nextInt(roleCodes.size()));
		return pickDemoUser(List.of(roleCode));
	}

	private String pickDemoUser(List<String> roleCodes) {
		List<String> candidates = listDemoUsers(roleCodes);
		if (candidates.isEmpty()) {
			return null;
		}
		return candidates.get(ThreadLocalRandom.current().nextInt(candidates.size()));
	}

	/* ------------------------------------------------------------------ */
	/* 刷新（托管 + 轮换 + 重放检测）                                       */
	/* ------------------------------------------------------------------ */

	private static BusinessException invalidRefreshToken() {
		return new BusinessException(401, ApiError.REFRESH_TOKEN_INVALID);
	}

	/** refreshToken 托管哈希（不落明文）：SHA-256 hex。 */
	public static String hashToken(String token) {
		try {
			byte[] digest = MessageDigest.getInstance("SHA-256")
					.digest(token.getBytes(java.nio.charset.StandardCharsets.UTF_8));
			return HexFormat.of().formatHex(digest);
		} catch (NoSuchAlgorithmException e) {
			throw new IllegalStateException("SHA-256 不可用", e);
		}
	}

	private void storeRefreshToken(String userId, String refreshToken) {
		Long exp = jwtService.decodeExp(refreshToken);
		OffsetDateTime expiresAt = exp != null
				? OffsetDateTime.ofInstant(java.time.Instant.ofEpochSecond(exp), java.time.ZoneOffset.UTC)
				: OffsetDateTime.now().plusDays(30);
		dsl.insertInto(REFRESH_TOKENS)
				.set(REFRESH_TOKENS.ID, Ids.nextId())
				.set(REFRESH_TOKENS.USER_ID, userId)
				.set(REFRESH_TOKENS.TOKEN_HASH, hashToken(refreshToken))
				.set(REFRESH_TOKENS.EXPIRES_AT, expiresAt)
				.set(REFRESH_TOKENS.CREATED_AT, OffsetDateTime.now())
				.execute();
	}

	/**
	 * 刷新访问令牌：验签 → type 校验 → 托管表存在且未过期 → ver 校验 →
	 * 事务内轮换（删旧行、插新行，新 refresh 继承原行 expiresAt 固定窗口）。
	 * 并发重放由 DELETE 行锁保证恰好一路成功（重放检测即 deleted==0 → 401）。
	 */
	@Transactional
	public RefreshResult refresh(String refreshToken, HttpServletRequest request) {
		if (refreshToken == null || refreshToken.isBlank()) {
			throw BusinessException.validation();
		}
		var claims = jwtService.verifyRefreshToken(refreshToken);
		if (claims == null) {
			throw invalidRefreshToken();
		}
		if (!"refresh".equals(claims.type())) {
			throw invalidRefreshToken();
		}

		String tokenHash = hashToken(refreshToken);
		var record = dsl.selectFrom(REFRESH_TOKENS)
				.where(REFRESH_TOKENS.TOKEN_HASH.eq(tokenHash))
				.fetchOne();
		if (record == null || record.getExpiresAt().toInstant().toEpochMilli() <= System.currentTimeMillis()) {
			throw invalidRefreshToken();
		}

		Integer ver = claims.ver();
		AuthUser currentUser = loadUserWithPermissions(claims.subject(), ver);
		if (currentUser == null) {
			throw invalidRefreshToken();
		}

		// 新 refreshToken 过期时间继承原行剩余窗口；不足 60s 时按 60s 兜底
		long remainingSeconds = Math.max(60,
				(record.getExpiresAt().toInstant().toEpochMilli() - System.currentTimeMillis()) / 1000);
		String accessToken = jwtService.signAccess(claims.subject(), claims.username(),
				ver == null ? 0 : ver);
		String newRefreshToken = jwtService.signRefresh(claims.subject(), claims.username(),
				ver == null ? 0 : ver, java.time.Duration.ofSeconds(remainingSeconds));

		// 轮换：删旧行（0 行 = 重放）→ 插新行；异常触发整体回滚
		int deleted = dsl.deleteFrom(REFRESH_TOKENS)
				.where(REFRESH_TOKENS.TOKEN_HASH.eq(tokenHash))
				.execute();
		if (deleted == 0) {
			throw invalidRefreshToken();
		}
		dsl.insertInto(REFRESH_TOKENS)
				.set(REFRESH_TOKENS.ID, Ids.nextId())
				.set(REFRESH_TOKENS.USER_ID, claims.subject())
				.set(REFRESH_TOKENS.TOKEN_HASH, hashToken(newRefreshToken))
				.set(REFRESH_TOKENS.EXPIRES_AT, record.getExpiresAt())
				.set(REFRESH_TOKENS.CREATED_AT, OffsetDateTime.now())
				.execute();

		return new RefreshResult(accessToken, newRefreshToken);
	}

	public record RefreshResult(String accessToken, String refreshToken) {
	}

	/* ------------------------------------------------------------------ */
	/* 登出                                                                */
	/* ------------------------------------------------------------------ */

	/**
	 * 有 refreshToken 精确撤销本设备会话；否则撤销该用户全部托管会话（全端下线）。
	 */
	public void logout(AuthUser user, String refreshToken, HttpServletRequest request) {
		if (refreshToken != null && !refreshToken.isEmpty()) {
			// 精确撤销必须叠加 user_id：否则持有他人 refreshToken 的调用者可以定向
			// 踢掉受害者会话（令牌哈希虽不可逆，但不应允许跨用户删除）。
			dsl.deleteFrom(REFRESH_TOKENS)
					.where(REFRESH_TOKENS.TOKEN_HASH.eq(hashToken(refreshToken))
							.and(REFRESH_TOKENS.USER_ID.eq(user.getId())))
					.execute();
		} else {
			dsl.deleteFrom(REFRESH_TOKENS)
					.where(REFRESH_TOKENS.USER_ID.eq(user.getId()))
					.execute();
		}
		try {
			logsWriter.recordAuthLog("login", "logout", user.getId(),
					ClientIpResolver.trustedIp(request), request.getHeader("user-agent"));
		} catch (Exception ignored) {
			// 日志写入失败不阻断主流程
		}
	}

	private void writeLoginLog(String action, String userId, HttpServletRequest request) {
		try {
			logsWriter.recordAuthLog("login", action, userId,
					ClientIpResolver.trustedIp(request), request.getHeader("user-agent"));
		} catch (Exception ignored) {
			// 日志写入失败不阻断主流程
		}
	}
}
