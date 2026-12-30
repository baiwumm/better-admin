package cc.betteradmin.users;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

import org.jooq.DSLContext;
import org.jooq.Record1;
import org.jooq.Record2;
import org.jooq.Result;
import org.jooq.SQLDialect;
import org.jooq.impl.DSL;
import org.jooq.tools.jdbc.MockConnection;
import org.jooq.tools.jdbc.MockDataProvider;
import org.jooq.tools.jdbc.MockResult;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.PasswordEncoder;

import cc.betteradmin.common.BusinessException;
import cc.betteradmin.common.Permissions;
import cc.betteradmin.common.org.OrgViews;
import cc.betteradmin.jooq.tables.RoleMenus;
import cc.betteradmin.jooq.tables.Roles;
import cc.betteradmin.jooq.tables.Posts;
import cc.betteradmin.jooq.tables.UserRoles;
import cc.betteradmin.jooq.tables.UserPosts;
import cc.betteradmin.jooq.tables.Users;
import cc.betteradmin.logs.LogsWriter;
import cc.betteradmin.model.AuthUser;
import cc.betteradmin.model.UserCreateRequest;
import cc.betteradmin.model.UserUpdateRequest;

/** 用户角色分配授权边界：验证 create / update 共用校验且反例在写库前被拒绝。 */
class UsersServiceRoleAssignmentTest {

	private static final DSLContext DSL_CONTEXT = DSL.using(SQLDialect.POSTGRES);
	private static final Roles ROLES = Roles.ROLES;
	private static final RoleMenus ROLE_MENUS = RoleMenus.ROLE_MENUS;
	private static final UserRoles USER_ROLES = UserRoles.USER_ROLES;
	private static final Users USERS = Users.USERS;

	private PasswordEncoder encoder;

	@BeforeEach
	void setUp() {
		encoder = mock(PasswordEncoder.class);
		when(encoder.encode(anyString())).thenReturn("encoded-password");
	}

	@Test
	void createRejectsSuperAdminAssignmentForNonSuperAdmin() {
		var sql = new ArrayList<String>();
		var service = service(provider(sql, Map.of("super", Permissions.SUPER_ADMIN_ROLE_CODE), List.of()));

		var error = assertThrows(BusinessException.class,
				() -> service.create(createRequest("super"), operator("operator", List.of("user_manager"), 7L)));

		assertRoleAssignmentForbidden(error);
		assertNoUserWrite(sql);
	}

	@Test
	void createRejectsRolePermissionsOutsideOperatorSubset() {
		var sql = new ArrayList<String>();
		var service = service(provider(sql, Map.of("auditor", "auditor"),
				List.of(Permissions.DELETE.bits())));

		var error = assertThrows(BusinessException.class,
				() -> service.create(createRequest("auditor"), operator("operator", List.of("user_manager"), 7L)));

		assertRoleAssignmentForbidden(error);
		assertNoUserWrite(sql);
	}

	@Test
	void updateRejectsNonSuperAdminChangingOwnRoles() {
		var sql = new ArrayList<String>();
		var service = service(provider(sql, Map.of("editor", "editor"), List.of()));

		var error = assertThrows(BusinessException.class,
				() -> service.update("operator", updateRequest("editor"),
						operator("operator", List.of("user_manager"), 7L)));

		assertRoleAssignmentForbidden(error);
		assertNoUserWrite(sql);
	}

	@Test
	void updateLocksTargetUserBeforeCheckingOwnRoles() {
		var sql = new ArrayList<String>();
		var service = service(provider(sql, Map.of("editor", "editor"), List.of()));

		var error = assertThrows(BusinessException.class,
				() -> service.update("operator", updateRequest("editor"),
						operator("operator", List.of("user_manager"), 7L)));

		assertRoleAssignmentForbidden(error);
		int userLockIndex = indexOfStatement(sql,
				statement -> statement.contains("\"users\"") && statement.contains("for update"));
		int existingRolesIndex = indexOfStatement(sql,
				statement -> statement.contains("\"user_roles\".\"role_id\""));
		assertTrue(userLockIndex >= 0, "角色校验前应锁定目标用户行");
		assertTrue(existingRolesIndex > userLockIndex, "自改角色集合检查应基于锁定后的绑定");
		assertNoUserWrite(sql);
	}

	@Test
	void updateRejectsClearingOwnRolesForNonSuperAdmin() {
		var sql = new ArrayList<String>();
		var service = service(provider(sql, Map.of("editor", "editor"), List.of(), Set.of(), Set.of("editor")));

		var error = assertThrows(BusinessException.class,
				() -> service.update("operator", updateRequest(), operator("operator", List.of("user_manager"), 7L)));

		assertRoleAssignmentForbidden(error);
		assertNoUserWrite(sql);
	}

	@Test
	void updateAllowsUnchangedOwnRoleSet() {
		var sql = new ArrayList<String>();
		var service = service(provider(sql, Map.of("editor", "editor"), List.of(), Set.of(), Set.of("editor")));

		var updated = service.update("operator", updateRequest("editor"),
				operator("operator", List.of("user_manager"), 7L));

		assertNotNull(updated);
		assertTrue(sql.stream().anyMatch(statement -> statement.startsWith("update")));
	}

	@Test
	void updateRejectsSuperAdminAssignmentForNonSuperAdmin() {
		var sql = new ArrayList<String>();
		var service = service(provider(sql, Map.of("super", Permissions.SUPER_ADMIN_ROLE_CODE), List.of()));

		var error = assertThrows(BusinessException.class,
				() -> service.update("target", updateRequest("super"),
						operator("operator", List.of("user_manager"), 7L)));

		assertRoleAssignmentForbidden(error);
		assertNoUserWrite(sql);
	}

	@Test
	void updateRejectsRemovingSuperAdminFromOtherUser() {
		var sql = new ArrayList<String>();
		var service = service(provider(sql, Map.of("editor", "editor"), List.of(), Set.of("target")));

		var error = assertThrows(BusinessException.class,
				() -> service.update("target", updateRequest("editor"),
						operator("operator", List.of("user_manager"), 7L)));

		assertRoleAssignmentForbidden(error);
		assertNoUserWrite(sql);
	}

	@Test
	void updateRejectsDisabledRole() {
		var sql = new ArrayList<String>();
		var service = service(provider(sql, Map.of(), List.of()));

		var error = assertThrows(BusinessException.class,
				() -> service.update("target", updateRequest("disabled"),
						operator("operator", List.of("user_manager"), 7L)));

		assertEquals(400, error.getStatus());
		assertEquals("VALIDATION_ERROR", error.getCode());
		assertTrue(sql.stream().anyMatch(statement -> statement.contains("\"roles\"")
				&& statement.contains("for update")));
		assertNoUserWrite(sql);
	}

	@Test
	void createAllowsRoleWithinOperatorPermissionSubset() {
		var sql = new ArrayList<String>();
		var service = service(provider(sql, Map.of("editor", "editor"),
				List.of(Permissions.SEARCH.bits() | Permissions.EDIT.bits())));

		var created = service.create(createRequest("editor"), operator("operator", List.of("user_manager"), 7L));

		assertNotNull(created);
	}

	@Test
	void superAdminCanStillAssignSuperAdminRole() {
		var sql = new ArrayList<String>();
		var service = service(provider(sql, Map.of("super", Permissions.SUPER_ADMIN_ROLE_CODE), List.of()));

		var created = service.create(createRequest("super"),
				operator("root", List.of(Permissions.SUPER_ADMIN_ROLE_CODE), Permissions.SUPER_ADMIN_BITS_POSITIVE));

		assertNotNull(created);
	}

	private UsersService service(MockDataProvider provider) {
		return new UsersService(DSL.using(new MockConnection(provider), SQLDialect.POSTGRES),
				mock(OrgViews.class), mock(LogsWriter.class), encoder);
	}

	private static MockDataProvider provider(List<String> sql, Map<String, String> roles, List<Long> roleBits) {
		return provider(sql, roles, roleBits, Set.of());
	}

	private static MockDataProvider provider(List<String> sql, Map<String, String> roles, List<Long> roleBits,
			Set<String> superAdminUserIds) {
		return provider(sql, roles, roleBits, superAdminUserIds, Set.of());
	}

	private static MockDataProvider provider(List<String> sql, Map<String, String> roles, List<Long> roleBits,
			Set<String> superAdminUserIds, Set<String> existingRoleIds) {
		return context -> {
			String statement = context.sql().toLowerCase(Locale.ROOT);
			sql.add(statement);
			int fromIndex = statement.indexOf(" from ");
			String selectList = fromIndex >= 0 ? statement.substring(0, fromIndex) : statement;
			if (statement.contains("role_menus")) {
				return results(roleBitsResult(roleBits));
			}
			if (selectList.startsWith("select") && selectList.contains("\"user_roles\".\"role_id\"")
					&& !selectList.contains("\"user_roles\".\"user_id\"")) {
				return results(roleIdsResult(existingRoleIds));
			}
			if (selectList.startsWith("select") && selectList.contains("\"user_roles\".\"user_id\"")
					&& !selectList.contains("\"user_roles\".\"role_id\"")) {
				return results(superAdminUserIdsResult(superAdminUserIds));
			}
			if (statement.startsWith("select") && statement.contains("user_roles")) {
				return results(new MockResult(0));
			}
			if (statement.contains("user_posts") || statement.contains("depts")) {
				return results(emptyPostsResult());
			}
			if (statement.contains("for update") && statement.contains("\"roles\"")) {
				return results(rolesResult(roles));
			}
			if (statement.contains("from") && statement.contains("\"users\"")) {
				return results(userResult());
			}
			if (statement.startsWith("insert") || statement.startsWith("update") || statement.startsWith("delete")) {
				return results(new MockResult(1));
			}
			return results(new MockResult(0));
		};
	}

	private static Result<Record2<String, String>> rolesResult(Map<String, String> roles) {
		Result<Record2<String, String>> result = DSL_CONTEXT.newResult(ROLES.ID, ROLES.CODE);
		roles.forEach((id, code) -> {
			Record2<String, String> row = DSL_CONTEXT.newRecord(ROLES.ID, ROLES.CODE);
			row.set(ROLES.ID, id);
			row.set(ROLES.CODE, code);
			result.add(row);
		});
		return result;
	}

	private static Result<Record1<Long>> roleBitsResult(List<Long> bits) {
		Result<Record1<Long>> result = DSL_CONTEXT.newResult(ROLE_MENUS.PERMISSIONS);
		for (Long value : bits) {
			Record1<Long> row = DSL_CONTEXT.newRecord(ROLE_MENUS.PERMISSIONS);
			row.set(ROLE_MENUS.PERMISSIONS, value);
			result.add(row);
		}
		return result;
	}

	private static Result<Record1<String>> superAdminUserIdsResult(Set<String> userIds) {
		Result<Record1<String>> result = DSL_CONTEXT.newResult(USER_ROLES.USER_ID);
		for (String userId : userIds) {
			Record1<String> row = DSL_CONTEXT.newRecord(USER_ROLES.USER_ID);
			row.set(USER_ROLES.USER_ID, userId);
			result.add(row);
		}
		return result;
	}

	private static Result<Record1<String>> roleIdsResult(Set<String> roleIds) {
		Result<Record1<String>> result = DSL_CONTEXT.newResult(USER_ROLES.ROLE_ID);
		for (String roleId : roleIds) {
			Record1<String> row = DSL_CONTEXT.newRecord(USER_ROLES.ROLE_ID);
			row.set(USER_ROLES.ROLE_ID, roleId);
			result.add(row);
		}
		return result;
	}

	private static Result<cc.betteradmin.jooq.tables.records.UsersRecord> userResult() {
		Result<cc.betteradmin.jooq.tables.records.UsersRecord> result = DSL_CONTEXT.newResult(USERS);
		var row = DSL_CONTEXT.newRecord(USERS);
		row.setId("returned-user");
		row.setUsername("returned-user");
		row.setEmail("returned@example.com");
		row.setDisplayName("Returned User");
		row.setStatus("active");
		row.setTokenVersion(0);
		result.add(row);
		return result;
	}

	private static Result<?> emptyPostsResult() {
		return DSL_CONTEXT.newResult(UserPosts.USER_POSTS.USER_ID, Posts.POSTS.ID, Posts.POSTS.NAME,
				Posts.POSTS.CATEGORY, UserPosts.USER_POSTS.IS_MAIN);
	}

	private static MockResult[] results(MockResult result) {
		return new MockResult[] { result };
	}

	private static MockResult[] results(Result<?> result) {
		return results(new MockResult(result.size(), result));
	}

	private static UserCreateRequest createRequest(String... roleIds) {
		var request = new UserCreateRequest();
		request.setUsername("alice");
		request.setEmail("alice@example.com");
		request.setPassword("StrongPass1A");
		request.setDisplayName("Alice");
		request.setRoleIds(List.of(roleIds));
		return request;
	}

	private static UserUpdateRequest updateRequest(String... roleIds) {
		var request = new UserUpdateRequest();
		request.setRoleIds(List.of(roleIds));
		return request;
	}

	private static AuthUser operator(String id, List<String> roles, long permissions) {
		var user = new AuthUser();
		user.setId(id);
		user.setRoles(roles);
		user.setPermissions(Long.toString(permissions));
		return user;
	}

	private static void assertRoleAssignmentForbidden(BusinessException error) {
		assertEquals(403, error.getStatus());
		assertEquals("ROLE_ASSIGNMENT_FORBIDDEN", error.getCode());
	}

	private static void assertNoUserWrite(List<String> sql) {
		assertFalse(sql.stream().anyMatch(statement -> statement.startsWith("insert")
				|| statement.startsWith("update") || statement.startsWith("delete")));
	}

	private static int indexOfStatement(List<String> sql, java.util.function.Predicate<String> predicate) {
		for (int i = 0; i < sql.size(); i++) {
			if (predicate.test(sql.get(i))) {
				return i;
			}
		}
		return -1;
	}
}
