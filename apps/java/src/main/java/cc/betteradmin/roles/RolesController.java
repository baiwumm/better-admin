package cc.betteradmin.roles;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

import cc.betteradmin.api.RolesApi;
import cc.betteradmin.common.OperatorContexts;
import cc.betteradmin.model.Pagination;
import cc.betteradmin.model.RoleCreateRequest;
import cc.betteradmin.model.RoleUpdateRequest;
import cc.betteradmin.model.RolesCreate200Response;
import cc.betteradmin.model.RolesGetMenus200Response;
import cc.betteradmin.model.RolesList200Response;
import cc.betteradmin.model.RolesListUsers200Response;
import cc.betteradmin.model.UsersBatchDelete200Response;
import jakarta.validation.Valid;

/** 角色控制器——实现契约生成的 RolesApi（super_admin 保护语义在 service 层）。 */
@RestController
public class RolesController implements RolesApi {

	private final RolesService rolesService;

	public RolesController(RolesService rolesService) {
		this.rolesService = rolesService;
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<RolesList200Response> rolesList(Integer page, Integer pageSize, String search,
			String enabled) {
		cc.betteradmin.common.QueryParams.validatePagination();
		cc.betteradmin.common.QueryParams.validateOptionalEnum("enabled", "true", "false");
		var result = rolesService.findAll(page, pageSize, search, enabled);
		return ResponseEntity.ok(new RolesList200Response()
				.data(result.data())
				.pagination(new Pagination().page(result.page()).pageSize(result.pageSize()).total((int) result.total())));
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<RolesCreate200Response> rolesGet(String id) {
		return ResponseEntity.ok(new RolesCreate200Response().data(rolesService.findOne(id)));
	}

	@Override
	@PreAuthorize("@perm.has('ADD')")
	public ResponseEntity<RolesCreate200Response> rolesCreate(@Valid RoleCreateRequest roleCreateRequest) {
		return ResponseEntity.ok(new RolesCreate200Response()
				.data(rolesService.create(roleCreateRequest, OperatorContexts.currentUserId())));
	}

	@Override
	@PreAuthorize("@perm.has('EDIT')")
	public ResponseEntity<RolesCreate200Response> rolesUpdate(String id, @Valid RoleUpdateRequest roleUpdateRequest) {
		return ResponseEntity.ok(new RolesCreate200Response()
				.data(rolesService.update(id, roleUpdateRequest, OperatorContexts.currentUserId())));
	}

	@Override
	@PreAuthorize("@perm.has('DELETE')")
	public ResponseEntity<UsersBatchDelete200Response> rolesDelete(String id) {
		rolesService.remove(id, OperatorContexts.currentUserId());
		return ResponseEntity.ok(new UsersBatchDelete200Response().data(null));
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<RolesListUsers200Response> rolesListUsers(String id, Integer page, Integer pageSize) {
		cc.betteradmin.common.QueryParams.validatePagination();
		var result = rolesService.findUsers(id, page, pageSize);
		return ResponseEntity.ok(new RolesListUsers200Response()
				.data(result.data())
				.pagination(new Pagination().page(result.page()).pageSize(result.pageSize()).total((int) result.total())));
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<RolesGetMenus200Response> rolesGetMenus(String id) {
		return ResponseEntity.ok(new RolesGetMenus200Response().data(rolesService.getMenus(id)));
	}

	@Override
	@PreAuthorize("@perm.has('GRANT')")
	public ResponseEntity<RolesGetMenus200Response> rolesUpdateMenus(String id,
			@Valid cc.betteradmin.model.RoleMenusUpdateRequest roleMenusUpdateRequest) {
		return ResponseEntity.ok(new RolesGetMenus200Response()
				.data(rolesService.updateMenus(id, roleMenusUpdateRequest, OperatorContexts.currentUserId(),
						OperatorContexts.currentUser())));
	}
}
