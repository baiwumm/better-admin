package cc.betteradmin.account;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

import org.jooq.DSLContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessException;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import cc.betteradmin.common.BusinessException;
import cc.betteradmin.common.Emails;
import cc.betteradmin.common.PgErrors;
import cc.betteradmin.common.PasswordPolicy;
import cc.betteradmin.common.RequestBodies;
import cc.betteradmin.jooq.tables.RefreshTokens;
import cc.betteradmin.jooq.tables.Roles;
import cc.betteradmin.jooq.tables.UserRoles;
import cc.betteradmin.jooq.tables.Users;
import cc.betteradmin.logs.LogsWriter;
import cc.betteradmin.model.AccountEmailUpdateRequest;
import cc.betteradmin.model.AccountPasswordUpdateRequest;
import cc.betteradmin.model.AccountProfile;
import cc.betteradmin.model.AccountProfileRolesInner;
import cc.betteradmin.model.AccountProfileUpdateRequest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 我的账户领域服务——与 Nest 的 account/account.service.ts 同逻辑（自助模块，
 * 仅登录态，不依赖权限位）：profile 读写、邮箱（当前密码确认 + 唯一冲突 409）、
 * 密码策略（含用户名 / 与当前相同 / tokenVersion+1 + 清空托管会话）、
 * 头像上传（Supabase Storage 服务端中转）与删除。
 *
 * 字段缺省语义按 Nest 的 DTO：「缺省 = 不修改，null = 清空」；presence 由
 * RequestBodies 从缓存的原始请求体判定（生成模型无法区分 absent 与 null）。
 */
@Service
public class AccountService {

	private static final Logger log = LoggerFactory.getLogger(AccountService.class);
	private static final Users USERS = Users.USERS;
	private static final UserRoles USER_ROLES = UserRoles.USER_ROLES;
	private static final Roles ROLES = Roles.ROLES;
	private static final RefreshTokens REFRESH_TOKENS = RefreshTokens.REFRESH_TOKENS;

	private static final Pattern WEBSITE_PREFIX = Pattern.compile("^https?://", Pattern.CASE_INSENSITIVE);
	private static final Pattern WEBSITE_FORMAT = Pattern.compile(
			"^(?:[a-zA-Z0-9-]+\\.)+[a-zA-Z]{2,63}(?::\\d{1,5})?(?:/\\S*)?$");
	private static final Pattern GITHUB_PREFIX = Pattern.compile(
			"^(?:https?://)?(?:www\\.)?github\\.com/", Pattern.CASE_INSENSITIVE);
	private static final Pattern GITHUB_FORMAT = Pattern.compile(
			"^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,37}[a-zA-Z0-9])?$");
	private static final Pattern X_PREFIX = Pattern.compile(
			"^(?:https?://)?(?:www\\.)?(?:x|twitter)\\.com/", Pattern.CASE_INSENSITIVE);
	private static final Pattern X_FORMAT = Pattern.compile("^[a-zA-Z0-9_]{4,15}$");

	private final DSLContext dsl;
	private final LogsWriter logsWriter;
	private final PasswordEncoder encoder;
	private final AvatarStorageService avatarStorage;
	private final ObjectMapper objectMapper = new ObjectMapper();

	public AccountService(DSLContext dsl, LogsWriter logsWriter, PasswordEncoder encoder,
			AvatarStorageService avatarStorage) {
		this.dsl = dsl;
		this.logsWriter = logsWriter;
		this.encoder = encoder;
		this.avatarStorage = avatarStorage;
	}

	/* ------------------------------------------------------------------ */
	/* 读取与视图                                                          */
	/* ------------------------------------------------------------------ */

	/** 加载未软删用户行，不存在（登录后账号被删）按 401 USER_NOT_FOUND 处理。 */
	private cc.betteradmin.jooq.tables.records.UsersRecord loadRow(String userId) {
		var row = dsl.selectFrom(USERS)
				.where(USERS.ID.eq(userId).and(USERS.DELETED_AT.isNull()))
				.fetchOne();
		if (row == null) {
			throw new BusinessException(401, "USER_NOT_FOUND", "用户不存在或已删除");
		}
		return row;
	}

	private List<AccountProfileRolesInner> loadRoles(String userId) {
		var rows = dsl.select(ROLES.ID, ROLES.NAME, ROLES.CODE)
				.from(ROLES)
				.join(USER_ROLES).on(ROLES.ID.eq(USER_ROLES.ROLE_ID))
				.where(USER_ROLES.USER_ID.eq(userId))
				.orderBy(ROLES.SORT.desc(), ROLES.NAME.asc())
				.fetch();
		List<AccountProfileRolesInner> roles = new ArrayList<>();
		for (var row : rows) {
			roles.add(new AccountProfileRolesInner().id(row.value1()).name(row.value2()).code(row.value3()));
		}
		return roles;
	}

	private AccountProfile buildProfile(String userId) {
		var row = loadRow(userId);
		return toProfile(row, loadRoles(userId));
	}

	private AccountProfile toProfile(cc.betteradmin.jooq.tables.records.UsersRecord row,
			List<AccountProfileRolesInner> roles) {
		AccountProfile view = new AccountProfile();
		view.setId(row.getId());
		view.setUsername(row.getUsername());
		view.setEmail(row.getEmail());
		view.setDisplayName(row.getDisplayName());
		view.setAvatar(row.getAvatar());
		view.setPhone(row.getPhone());
		view.setTags(row.getTags() == null ? List.of() : List.of(row.getTags()));
		view.setWebsite(row.getWebsite());
		view.setGithubUsername(row.getGithubUsername());
		view.setxUsername(row.getXUsername());
		view.setStatus(AccountProfile.StatusEnum.fromValue(row.getStatus()));
		view.setRoles(roles);
		view.setCreatedAt(row.getCreatedAt());
		view.setUpdatedAt(row.getUpdatedAt());
		view.setLastLoginAt(row.getLastLoginAt());
		return view;
	}

	public AccountProfile getProfile(String userId) {
		return buildProfile(userId);
	}

	/* ------------------------------------------------------------------ */
	/* 修改基本信息                                                        */
	/* ------------------------------------------------------------------ */

	private String[] normalizeTags(List<String> raw) {
		LinkedHashSet<String> seen = new LinkedHashSet<>();
		for (String item : raw) {
			String tag = item == null ? "" : item.trim();
			if (tag.isEmpty()) {
				continue;
			}
			if (tag.length() > 20) {
				throw new BusinessException(400, "VALIDATION_ERROR", "单个标签不能超过 20 个字符");
			}
			seen.add(tag);
		}
		if (seen.size() > 10) {
			throw new BusinessException(400, "VALIDATION_ERROR", "标签最多 10 个");
		}
		return seen.toArray(new String[0]);
	}

	/** 剥离可选协议前缀后 trim；空串归一为 null（语义 = 清空）。与 Nest 的 stripPrefix 同口径。 */
	private static String stripPrefix(String raw, Pattern prefix) {
		if (raw == null) {
			return null;
		}
		String stripped = prefix.matcher(raw.trim()).replaceFirst("");
		return stripped.isEmpty() ? null : stripped;
	}

	private static String normalizeGithub(String raw) {
		if (raw == null) {
			return null;
		}
		String value = GITHUB_PREFIX.matcher(raw.trim()).replaceFirst("");
		if (value.isEmpty()) {
			return null;
		}
		if (value.length() > 39 || !GITHUB_FORMAT.matcher(value).matches()) {
			throw new BusinessException(400, "VALIDATION_ERROR", "GitHub 用户名格式不正确");
		}
		return value;
	}

	private static String normalizeX(String raw) {
		if (raw == null) {
			return null;
		}
		String value = X_PREFIX.matcher(raw.trim()).replaceFirst("");
		if (value.isEmpty()) {
			return null;
		}
		if (value.length() > 15 || !X_FORMAT.matcher(value).matches()) {
			throw new BusinessException(400, "VALIDATION_ERROR", "X 用户名格式不正确");
		}
		return value;
	}

	private static String normalizeWebsite(String raw) {
		if (raw == null) {
			return null;
		}
		String value = stripPrefix(raw, WEBSITE_PREFIX);
		if (value == null) {
			return null;
		}
		if (value.length() > 255 || !WEBSITE_FORMAT.matcher(value).matches()) {
			throw new BusinessException(400, "VALIDATION_ERROR", "网站格式不正确，示例：baidu.com");
		}
		return value;
	}

	public AccountProfile updateProfile(String userId, AccountProfileUpdateRequest dto, JsonNode body) {
		var existing = loadRow(userId);
		boolean hasDisplayName = RequestBodies.has(body, "displayName");
		boolean hasPhone = RequestBodies.has(body, "phone");
		boolean hasTags = RequestBodies.has(body, "tags");
		boolean hasWebsite = RequestBodies.has(body, "website");
		boolean hasGithub = RequestBodies.has(body, "githubUsername");
		boolean hasX = RequestBodies.has(body, "xUsername");

		List<String> fields = new ArrayList<>();
		boolean any = false;
		String newDisplayName = existing.getDisplayName();
		String newPhone = existing.getPhone();
		String[] newTags = existing.getTags();
		String newWebsite = existing.getWebsite();
		String newGithub = existing.getGithubUsername();
		String newX = existing.getXUsername();

		if (hasDisplayName) {
			newDisplayName = dto.getDisplayName();
			fields.add("displayName");
			any = true;
		}
		if (hasPhone) {
			newPhone = dto.getPhone();
			fields.add("phone");
			any = true;
		}
		if (hasTags) {
			if (dto.getTags() == null) {
				throw BusinessException.validation();
			}
			newTags = normalizeTags(dto.getTags());
			fields.add("tags");
			any = true;
		}
		if (hasWebsite) {
			newWebsite = normalizeWebsite(dto.getWebsite());
			fields.add("website");
			any = true;
		}
		if (hasGithub) {
			newGithub = normalizeGithub(dto.getGithubUsername());
			fields.add("githubUsername");
			any = true;
		}
		if (hasX) {
			newX = normalizeX(dto.getxUsername());
			fields.add("xUsername");
			any = true;
		}

		if (any) {
			try {
				dsl.update(USERS)
						.set(USERS.DISPLAY_NAME, newDisplayName)
						.set(USERS.PHONE, newPhone)
						.set(USERS.TAGS, newTags)
						.set(USERS.WEBSITE, newWebsite)
						.set(USERS.GITHUB_USERNAME, newGithub)
						.set(USERS.X_USERNAME, newX)
						.set(USERS.UPDATED_AT, OffsetDateTime.now())
						.where(USERS.ID.eq(userId))
						.execute();
			} catch (DataAccessException err) {
				if (PgErrors.hasConstraint(err, "users_display_name")) {
					throw BusinessException.validation();
				}
				throw err;
			}
			Map<String, Object> detail = new LinkedHashMap<>();
			detail.put("fields", fields);
			writeLog("account.profile_update", userId, detail);
		}
		return buildProfile(userId);
	}

	/* ------------------------------------------------------------------ */
	/* 修改邮箱 / 密码                                                     */
	/* ------------------------------------------------------------------ */

	private void assertCurrentPassword(String passwordHash, String currentPassword) {
		if (currentPassword == null || !encoder.matches(currentPassword, passwordHash)) {
			throw new BusinessException(400, "CURRENT_PASSWORD_INCORRECT", "当前密码不正确");
		}
	}

	public AccountProfile updateEmail(String userId, AccountEmailUpdateRequest dto) {
		Emails.assertValid(dto.getEmail());
		var existing = loadRow(userId);
		if (dto.getCurrentPassword() == null || dto.getCurrentPassword().isEmpty()) {
			throw BusinessException.validation();
		}
		assertCurrentPassword(existing.getPasswordHash(), dto.getCurrentPassword());

		if (!dto.getEmail().equals(existing.getEmail())) {
			try {
				dsl.update(USERS)
						.set(USERS.EMAIL, dto.getEmail())
						.set(USERS.UPDATED_AT, OffsetDateTime.now())
						.where(USERS.ID.eq(userId))
						.execute();
			} catch (DataAccessException err) {
				if (PgErrors.constraintName(err).contains("email")
						|| PgErrors.messageHasConstraint(err, "email")) {
					throw new BusinessException(409, "EMAIL_EXISTS", "邮箱已存在");
				}
				throw err;
			}
			Map<String, Object> detail = new LinkedHashMap<>();
			detail.put("email", dto.getEmail());
			writeLog("account.email_update", userId, detail);
		}
		return buildProfile(userId);
	}

	@Transactional
	public Void updatePassword(String userId, AccountPasswordUpdateRequest dto) {
		var existing = loadRow(userId);
		if (dto.getCurrentPassword() == null || dto.getCurrentPassword().isEmpty()) {
			throw BusinessException.validation();
		}
		assertCurrentPassword(existing.getPasswordHash(), dto.getCurrentPassword());
		PasswordPolicy.assertNotContainingUsername(dto.getNewPassword(), existing.getUsername());
		PasswordPolicy.assertNotSameAsCurrent(dto.getNewPassword(), existing.getPasswordHash(), encoder);

		String passwordHash = encoder.encode(dto.getNewPassword());
		// 写新密码（tokenVersion+1）与清空托管 refreshToken 同一事务（不留中间态）
		dsl.update(USERS)
				.set(USERS.PASSWORD_HASH, passwordHash)
				.set(USERS.TOKEN_VERSION, existing.getTokenVersion() + 1)
				.set(USERS.UPDATED_AT, OffsetDateTime.now())
				.where(USERS.ID.eq(userId))
				.execute();
		dsl.deleteFrom(REFRESH_TOKENS).where(REFRESH_TOKENS.USER_ID.eq(userId)).execute();
		writeLog("account.password_update", userId, null);
		return null;
	}

	/* ------------------------------------------------------------------ */
	/* 头像                                                                */
	/* ------------------------------------------------------------------ */

	public record AvatarResult(String avatar) {
	}

	public AvatarResult updateAvatar(String userId, String mimetype, long size, byte[] buffer) {
		var existing = loadRow(userId);
		String previousObjectPath = avatarStorage.objectPathFromUrl(existing.getAvatar());
		String avatar = avatarStorage.upload(userId, mimetype, size, buffer);
		dsl.update(USERS)
				.set(USERS.AVATAR, avatar)
				.set(USERS.UPDATED_AT, OffsetDateTime.now())
				.where(USERS.ID.eq(userId))
				.execute();
		String nextObjectPath = avatarStorage.objectPathFromUrl(avatar);
		if (previousObjectPath != null && !previousObjectPath.equals(nextObjectPath)) {
			avatarStorage.removeObject(previousObjectPath);
		}
		writeLog("account.avatar_update", userId, null);
		return new AvatarResult(avatar);
	}

	public AccountProfile deleteAvatar(String userId) {
		var row = loadRow(userId);
		if (row.getAvatar() != null) {
			String objectPath = avatarStorage.objectPathFromUrl(row.getAvatar());
			if (objectPath != null) {
				avatarStorage.removeObject(objectPath);
			}
		}
		dsl.update(USERS)
				.set(USERS.AVATAR, (String) null)
				.set(USERS.UPDATED_AT, OffsetDateTime.now())
				.where(USERS.ID.eq(userId))
				.execute();
		writeLog("account.avatar_delete", userId, null);
		return buildProfile(userId);
	}

	private void writeLog(String action, String operatorId, Object detail) {
		try {
			String detailJson = detail == null ? null : objectMapper.writeValueAsString(detail);
			logsWriter.recordOperationLog(action, operatorId, detailJson);
		} catch (Exception e) {
			log.error("[account] 写入日志失败", e);
		}
	}
}
