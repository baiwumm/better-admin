package cc.betteradmin.org;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

import cc.betteradmin.api.DirectoryApi;
import cc.betteradmin.model.Pagination;
import cc.betteradmin.model.RolesListUsers200Response;

/** 人员通讯录控制器——实现契约生成的 DirectoryApi（全员只读视图）。 */
@RestController
public class DirectoryController implements DirectoryApi {

	private final DirectoryService directoryService;

	public DirectoryController(DirectoryService directoryService) {
		this.directoryService = directoryService;
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<RolesListUsers200Response> directoryList(Integer page, Integer pageSize, String deptId,
			String keyword, String employmentStatus, String sort, String order) {
		cc.betteradmin.common.QueryParams.validatePagination();
		cc.betteradmin.common.QueryParams.validateOptionalEnum("employmentStatus", "employed", "resigned", "all");
		cc.betteradmin.common.QueryParams.validateOptionalEnum("order", "asc", "desc");
		var result = directoryService.findAll(page, pageSize, deptId, keyword, employmentStatus, sort, order);
		return ResponseEntity.ok(new RolesListUsers200Response()
				.data(result.data())
				.pagination(new Pagination().page(result.page()).pageSize(result.pageSize()).total((int) result.total())));
	}
}
