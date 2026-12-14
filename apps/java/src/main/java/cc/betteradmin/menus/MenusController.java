package cc.betteradmin.menus;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

import cc.betteradmin.api.MenusApi;
import cc.betteradmin.common.OperatorContexts;
import cc.betteradmin.model.AddChildRequest;
import cc.betteradmin.model.AuthUser;
import cc.betteradmin.model.MenuCreateRequest;
import cc.betteradmin.model.MenuUpdateRequest;
import cc.betteradmin.model.MenusCreate200Response;
import cc.betteradmin.model.MenusTree200Response;
import cc.betteradmin.model.UsersBatchDelete200Response;
import jakarta.validation.Valid;

/**
 * 菜单控制器——实现契约生成的 MenusApi。GET /menus（可见性过滤树）与
 * GET /menus/tree（管理全量树）都必须声明在 @Get(':id') 之前——生成接口由
 * 契约路径顺序保证（tree 在 :id 前），Spring 路由匹配也以更具体的路径优先。
 */
@RestController
public class MenusController implements MenusApi {

	private final MenusService menusService;

	public MenusController(MenusService menusService) {
		this.menusService = menusService;
	}

	private static MenusService.MenuUser currentUser() {
		AuthUser user = cc.betteradmin.common.OperatorContexts.currentUser();
		return MenusService.fromAuthUser(user);
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<MenusTree200Response> menusTree() {
		return ResponseEntity.ok(new MenusTree200Response().data(menusService.findTree(currentUser())));
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<MenusTree200Response> menusManageTree(String search, String order) {
		return ResponseEntity.ok(new MenusTree200Response().data(menusService.findManageTree(currentUser(), search, order)));
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<MenusCreate200Response> menusGet(String id) {
		return ResponseEntity.ok(new MenusCreate200Response().data(menusService.findOne(id, currentUser())));
	}

	@Override
	@PreAuthorize("@perm.has('ADD')")
	public ResponseEntity<MenusCreate200Response> menusCreate(@Valid MenuCreateRequest menuCreateRequest) {
		return ResponseEntity.ok(new MenusCreate200Response()
				.data(menusService.create(menuCreateRequest, OperatorContexts.currentUserId())));
	}

	@Override
	@PreAuthorize("@perm.has('ADD_CHILD')")
	public ResponseEntity<MenusCreate200Response> menusAddChild(String id, @Valid AddChildRequest addChildRequest) {
		return ResponseEntity.ok(new MenusCreate200Response()
				.data(menusService.addChild(id, addChildRequest, OperatorContexts.currentUserId())));
	}

	@Override
	@PreAuthorize("@perm.has('EDIT')")
	public ResponseEntity<MenusCreate200Response> menusUpdate(String id, @Valid MenuUpdateRequest menuUpdateRequest) {
		return ResponseEntity.ok(new MenusCreate200Response()
				.data(menusService.update(id, menuUpdateRequest, OperatorContexts.currentUserId())));
	}

	@Override
	@PreAuthorize("@perm.has('DELETE')")
	public ResponseEntity<UsersBatchDelete200Response> menusDelete(String id) {
		menusService.remove(id, OperatorContexts.currentUserId());
		return ResponseEntity.ok(new UsersBatchDelete200Response().data(null));
	}
}
