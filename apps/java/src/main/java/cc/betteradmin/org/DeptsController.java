package cc.betteradmin.org;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

import cc.betteradmin.api.DeptsApi;
import cc.betteradmin.common.OperatorContexts;
import cc.betteradmin.model.DeptCreateRequest;
import cc.betteradmin.model.DeptSortRequest;
import cc.betteradmin.model.DeptUpdateRequest;
import cc.betteradmin.model.DeptsCreate200Response;
import cc.betteradmin.model.DeptsList200Response;
import cc.betteradmin.model.DeptsTree200Response;
import cc.betteradmin.model.Pagination;
import cc.betteradmin.model.UsersBatchDelete200Response;
import jakarta.validation.Valid;

/** 组织控制器——实现契约生成的 DeptsApi（三级删除阻断 / 防环语义在 service 层）。 */
@RestController
public class DeptsController implements DeptsApi {

	private final DeptsService deptsService;

	public DeptsController(DeptsService deptsService) {
		this.deptsService = deptsService;
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<DeptsTree200Response> deptsTree() {
		return ResponseEntity.ok(new DeptsTree200Response().data(deptsService.findTree()));
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<DeptsList200Response> deptsList(Integer page, Integer pageSize, String parentId,
			String keyword, String status, String sort, String order) {
		cc.betteradmin.common.QueryParams.validatePagination();
		cc.betteradmin.common.QueryParams.validateOptionalEnum("status", "enabled", "disabled");
		cc.betteradmin.common.QueryParams.validateOptionalEnum("order", "asc", "desc");
		var result = deptsService.findAll(page, pageSize, parentId, keyword, status, sort, order);
		return ResponseEntity.ok(new DeptsList200Response()
				.data(result.data())
				.pagination(new Pagination().page(result.page()).pageSize(result.pageSize()).total((int) result.total())));
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<DeptsCreate200Response> deptsGet(String id) {
		return ResponseEntity.ok(new DeptsCreate200Response().data(deptsService.findOne(id)));
	}

	@Override
	@PreAuthorize("@perm.has('ADD')")
	public ResponseEntity<DeptsCreate200Response> deptsCreate(@Valid DeptCreateRequest deptCreateRequest) {
		return ResponseEntity.ok(new DeptsCreate200Response()
				.data(deptsService.create(deptCreateRequest, OperatorContexts.currentUserId())));
	}

	@Override
	@PreAuthorize("@perm.has('EDIT')")
	public ResponseEntity<DeptsCreate200Response> deptsUpdate(String id, @Valid DeptUpdateRequest deptUpdateRequest) {
		return ResponseEntity.ok(new DeptsCreate200Response()
				.data(deptsService.update(id, deptUpdateRequest, OperatorContexts.currentUserId())));
	}

	@Override
	@PreAuthorize("@perm.has('DELETE')")
	public ResponseEntity<UsersBatchDelete200Response> deptsDelete(String id) {
		deptsService.remove(id, OperatorContexts.currentUserId());
		return ResponseEntity.ok(new UsersBatchDelete200Response().data(null));
	}

	@Override
	@PreAuthorize("@perm.has('EDIT')")
	public ResponseEntity<UsersBatchDelete200Response> deptsSort(@Valid DeptSortRequest deptSortRequest) {
		deptsService.sort(deptSortRequest, OperatorContexts.currentUserId());
		return ResponseEntity.ok(new UsersBatchDelete200Response().data(null));
	}
}
