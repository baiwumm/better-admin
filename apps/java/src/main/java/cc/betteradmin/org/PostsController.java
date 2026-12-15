package cc.betteradmin.org;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

import cc.betteradmin.api.PostsApi;
import cc.betteradmin.common.OperatorContexts;
import cc.betteradmin.model.Pagination;
import cc.betteradmin.model.PostCreateRequest;
import cc.betteradmin.model.PostUpdateRequest;
import cc.betteradmin.model.PostsCreate200Response;
import cc.betteradmin.model.PostsList200Response;
import cc.betteradmin.model.RolesListUsers200Response;
import cc.betteradmin.model.UsersBatchDelete200Response;
import jakarta.validation.Valid;

/** 岗位控制器——实现契约生成的 PostsApi（在职人数 409 / 关联清理在 service 层）。 */
@RestController
public class PostsController implements PostsApi {

	private final PostsService postsService;

	public PostsController(PostsService postsService) {
		this.postsService = postsService;
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<PostsList200Response> postsList(Integer page, Integer pageSize, String deptId,
			String keyword, String category, String status, String sort, String order) {
		cc.betteradmin.common.QueryParams.validatePagination();
		cc.betteradmin.common.QueryParams.validateOptionalEnum("category", "management", "professional", "production");
		cc.betteradmin.common.QueryParams.validateOptionalEnum("status", "enabled", "disabled");
		cc.betteradmin.common.QueryParams.validateOptionalEnum("order", "asc", "desc");
		var result = postsService.findAll(page, pageSize, deptId, keyword, category, status, sort, order);
		return ResponseEntity.ok(new PostsList200Response()
				.data(result.data())
				.pagination(new Pagination().page(result.page()).pageSize(result.pageSize()).total((int) result.total())));
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<PostsCreate200Response> postsGet(String id) {
		return ResponseEntity.ok(new PostsCreate200Response().data(postsService.findOne(id)));
	}

	@Override
	@PreAuthorize("@perm.has('ADD')")
	public ResponseEntity<PostsCreate200Response> postsCreate(@Valid PostCreateRequest postCreateRequest) {
		return ResponseEntity.ok(new PostsCreate200Response()
				.data(postsService.create(postCreateRequest, OperatorContexts.currentUserId())));
	}

	@Override
	@PreAuthorize("@perm.has('EDIT')")
	public ResponseEntity<PostsCreate200Response> postsUpdate(String id, @Valid PostUpdateRequest postUpdateRequest) {
		return ResponseEntity.ok(new PostsCreate200Response()
				.data(postsService.update(id, postUpdateRequest, OperatorContexts.currentUserId())));
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<RolesListUsers200Response> postsListMembers(String id, Integer page, Integer pageSize) {
		cc.betteradmin.common.QueryParams.validatePagination();
		var result = postsService.findMembers(id, page, pageSize);
		return ResponseEntity.ok(new RolesListUsers200Response()
				.data(result.data())
				.pagination(new Pagination().page(result.page()).pageSize(result.pageSize()).total((int) result.total())));
	}

	@Override
	@PreAuthorize("@perm.has('DELETE')")
	public ResponseEntity<UsersBatchDelete200Response> postsDelete(String id) {
		postsService.remove(id, OperatorContexts.currentUserId());
		return ResponseEntity.ok(new UsersBatchDelete200Response().data(null));
	}
}
