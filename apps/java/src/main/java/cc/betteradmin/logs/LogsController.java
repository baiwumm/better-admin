package cc.betteradmin.logs;

import java.util.Arrays;
import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;

import cc.betteradmin.api.LogsApi;
import cc.betteradmin.common.BusinessException;
import cc.betteradmin.common.OperatorContexts;
import cc.betteradmin.model.LogsGet200Response;
import cc.betteradmin.model.LogsList200Response;
import cc.betteradmin.model.Pagination;
import cc.betteradmin.model.UsersBatchDelete200Response;

/** 日志控制器——实现契约生成的 LogsApi。 */
@RestController
public class LogsController implements LogsApi {

	private final LogsService logsService;

	public LogsController(LogsService logsService) {
		this.logsService = logsService;
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<LogsList200Response> logsList(Integer page, Integer pageSize, String type, String search) {
		cc.betteradmin.common.QueryParams.validatePagination();
		cc.betteradmin.common.QueryParams.validateOptionalEnum("type", "operation", "login", "api", "error");
		var result = logsService.list(page, pageSize, type, search);
		return ResponseEntity.ok(new LogsList200Response()
				.data(result.data())
				.pagination(new Pagination().page(result.page()).pageSize(result.pageSize()).total((int) result.total())));
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<LogsGet200Response> logsGet(String id) {
		return ResponseEntity.ok(new LogsGet200Response().data(logsService.findOne(id)));
	}

	@Override
	@PreAuthorize("@perm.has('BATCH_DELETE')")
	public ResponseEntity<UsersBatchDelete200Response> logsBatchDelete(String ids) {
		if (ids == null || ids.isEmpty()) {
			throw BusinessException.validation();
		}
		List<String> idList = Arrays.asList(ids.split(",", -1));
		logsService.batchRemove(idList, OperatorContexts.currentUserId());
		return ResponseEntity.ok(new UsersBatchDelete200Response().data(null));
	}

	@Override
	@PreAuthorize("@perm.has('DELETE')")
	public ResponseEntity<UsersBatchDelete200Response> logsDelete(String id) {
		logsService.remove(id, OperatorContexts.currentUserId());
		return ResponseEntity.ok(new UsersBatchDelete200Response().data(null));
	}
}
