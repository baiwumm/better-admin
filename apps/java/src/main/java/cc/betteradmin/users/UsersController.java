package cc.betteradmin.users;

import java.util.Arrays;
import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

import cc.betteradmin.api.UsersApi;
import cc.betteradmin.common.BusinessException;
import cc.betteradmin.common.OperatorContexts;
import cc.betteradmin.model.Pagination;
import cc.betteradmin.model.StatusUpdateRequest;
import cc.betteradmin.model.UserCreateRequest;
import cc.betteradmin.model.UserUpdateRequest;
import cc.betteradmin.model.UsersBatchDelete200Response;
import cc.betteradmin.model.UsersCreate200Response;
import cc.betteradmin.model.UsersList200Response;
import jakarta.validation.Valid;

/**
 * 用户控制器——实现契约生成的 UsersApi。权限位与 Nest 的 @Permissions 注解一致：
 * SEARCH（读）/ ADD / EDIT / DELETE / BATCH_DELETE / RESET_PASSWORD。
 * SELF / 内置 admin / super_admin 保护的语义在 service 层（Nest 同位）。
 */
@RestController
public class UsersController implements UsersApi {

	private final UsersService usersService;

	public UsersController(UsersService usersService) {
		this.usersService = usersService;
	}

	private static UsersList200Response listResponse(UsersService.ListResult result) {
		return new UsersList200Response()
				.data(result.data())
				.pagination(new Pagination()
						.page(result.page())
						.pageSize(result.pageSize())
						.total((int) result.total()));
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<UsersList200Response> usersList(Integer page, Integer pageSize, String search,
			String status, String sort, String order) {
		cc.betteradmin.common.QueryParams.validatePagination();
		cc.betteradmin.common.QueryParams.validateOptionalEnum("status", "active", "disabled");
		cc.betteradmin.common.QueryParams.validateOptionalEnum("order", "asc", "desc");
		return ResponseEntity.ok(listResponse(usersService.findAll(page, pageSize, search, status, sort, order)));
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<UsersCreate200Response> usersGet(String id) {
		return ResponseEntity.ok(new UsersCreate200Response().data(usersService.findOne(id)));
	}

	@Override
	@PreAuthorize("@perm.has('ADD')")
	public ResponseEntity<UsersCreate200Response> usersCreate(@Valid UserCreateRequest userCreateRequest) {
		return ResponseEntity.ok(new UsersCreate200Response()
				.data(usersService.create(userCreateRequest, OperatorContexts.currentUserId())));
	}

	@Override
	@PreAuthorize("@perm.has('EDIT')")
	public ResponseEntity<UsersCreate200Response> usersUpdate(String id, @Valid UserUpdateRequest userUpdateRequest) {
		return ResponseEntity.ok(new UsersCreate200Response()
				.data(usersService.update(id, userUpdateRequest, OperatorContexts.currentUserId())));
	}

	@Override
	@PreAuthorize("@perm.has('DELETE')")
	public ResponseEntity<UsersBatchDelete200Response> usersDelete(String id) {
		usersService.remove(id, OperatorContexts.currentUserId());
		return ResponseEntity.ok(new UsersBatchDelete200Response().data(null));
	}

	@Override
	@PreAuthorize("@perm.has('BATCH_DELETE')")
	public ResponseEntity<UsersBatchDelete200Response> usersBatchDelete(String ids) {
		if (ids == null || ids.isEmpty()) {
			throw BusinessException.validation();
		}
		List<String> idList = Arrays.stream(ids.split(",", -1)).toList();
		usersService.batchRemove(idList, OperatorContexts.currentUserId());
		return ResponseEntity.ok(new UsersBatchDelete200Response().data(null));
	}

	@Override
	@PreAuthorize("@perm.has('RESET_PASSWORD')")
	public ResponseEntity<UsersBatchDelete200Response> usersResetPassword(String id,
			@Valid cc.betteradmin.model.ResetPasswordRequest resetPasswordRequest) {
		if (resetPasswordRequest == null || resetPasswordRequest.getNewPassword() == null
				|| resetPasswordRequest.getNewPassword().isBlank()) {
			throw BusinessException.validation();
		}
		usersService.resetPassword(id, resetPasswordRequest.getNewPassword(), OperatorContexts.currentUserId());
		return ResponseEntity.ok(new UsersBatchDelete200Response().data(null));
	}

	@Override
	@PreAuthorize("@perm.has('EDIT')")
	public ResponseEntity<UsersCreate200Response> usersUpdateStatus(String id,
			@Valid StatusUpdateRequest statusUpdateRequest) {
		if (statusUpdateRequest == null || statusUpdateRequest.getStatus() == null) {
			throw BusinessException.validation();
		}
		return ResponseEntity.ok(new UsersCreate200Response()
				.data(usersService.updateStatus(id, statusUpdateRequest.getStatus().getValue(),
						OperatorContexts.currentUserId())));
	}
}
