package cc.betteradmin.dict;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

import cc.betteradmin.api.DictApi;
import cc.betteradmin.common.OperatorContexts;
import cc.betteradmin.model.DictItemCreateRequest;
import cc.betteradmin.model.DictItemUpdateRequest;
import cc.betteradmin.model.DictItemsCreate200Response;
import cc.betteradmin.model.DictItemsList200Response;
import cc.betteradmin.model.DictTypeCreateRequest;
import cc.betteradmin.model.DictTypeUpdateRequest;
import cc.betteradmin.model.DictTypesCreate200Response;
import cc.betteradmin.model.DictTypesList200Response;
import cc.betteradmin.model.UsersBatchDelete200Response;
import jakarta.validation.Valid;

/** 字典控制器——实现契约生成的 DictApi（类型 / 项两族 CRUD）。 */
@RestController
public class DictController implements DictApi {

	private final DictService dictService;

	public DictController(DictService dictService) {
		this.dictService = dictService;
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<DictTypesList200Response> dictTypesList() {
		return ResponseEntity.ok(new DictTypesList200Response().data(dictService.listTypes()));
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<DictTypesCreate200Response> dictTypesGet(String code) {
		return ResponseEntity.ok(new DictTypesCreate200Response().data(dictService.getType(code)));
	}

	@Override
	@PreAuthorize("@perm.has('ADD')")
	public ResponseEntity<DictTypesCreate200Response> dictTypesCreate(@Valid DictTypeCreateRequest dictTypeCreateRequest) {
		return ResponseEntity.ok(new DictTypesCreate200Response()
				.data(dictService.createType(dictTypeCreateRequest, OperatorContexts.currentUserId())));
	}

	@Override
	@PreAuthorize("@perm.has('EDIT')")
	public ResponseEntity<DictTypesCreate200Response> dictTypesUpdate(String code,
			@Valid DictTypeUpdateRequest dictTypeUpdateRequest) {
		return ResponseEntity.ok(new DictTypesCreate200Response()
				.data(dictService.updateType(code, dictTypeUpdateRequest, OperatorContexts.currentUserId())));
	}

	@Override
	@PreAuthorize("@perm.has('DELETE')")
	public ResponseEntity<UsersBatchDelete200Response> dictTypesDelete(String code) {
		dictService.deleteType(code, OperatorContexts.currentUserId());
		return ResponseEntity.ok(new UsersBatchDelete200Response().data(null));
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<DictItemsList200Response> dictItemsList(String code) {
		return ResponseEntity.ok(new DictItemsList200Response().data(dictService.listItems(code)));
	}

	@Override
	@PreAuthorize("@perm.has('ADD')")
	public ResponseEntity<DictItemsCreate200Response> dictItemsCreate(String code,
			@Valid DictItemCreateRequest dictItemCreateRequest) {
		return ResponseEntity.ok(new DictItemsCreate200Response()
				.data(dictService.createItem(code, dictItemCreateRequest, OperatorContexts.currentUserId())));
	}

	@Override
	@PreAuthorize("@perm.has('EDIT')")
	public ResponseEntity<DictItemsCreate200Response> dictItemsUpdate(String id,
			@Valid DictItemUpdateRequest dictItemUpdateRequest) {
		return ResponseEntity.ok(new DictItemsCreate200Response()
				.data(dictService.updateItem(id, dictItemUpdateRequest, OperatorContexts.currentUserId())));
	}

	@Override
	@PreAuthorize("@perm.has('DELETE')")
	public ResponseEntity<UsersBatchDelete200Response> dictItemsDelete(String id) {
		dictService.deleteItem(id, OperatorContexts.currentUserId());
		return ResponseEntity.ok(new UsersBatchDelete200Response().data(null));
	}
}
