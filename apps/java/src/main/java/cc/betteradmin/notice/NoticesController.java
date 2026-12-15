package cc.betteradmin.notice;

import java.util.regex.Pattern;

import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import cc.betteradmin.api.NoticesApi;
import cc.betteradmin.common.BusinessException;
import cc.betteradmin.common.ClientIpResolver;
import cc.betteradmin.common.OperatorContexts;
import cc.betteradmin.common.RequestBodies;
import cc.betteradmin.model.AuthUser;
import cc.betteradmin.model.NoticeCreateRequest;
import cc.betteradmin.model.NoticeScope;
import cc.betteradmin.model.NoticeUpdateRequest;
import cc.betteradmin.model.NoticesCreate200Response;
import cc.betteradmin.model.NoticesList200Response;
import cc.betteradmin.model.NoticesReadStats200Response;
import cc.betteradmin.model.NoticesRemind200Response;
import cc.betteradmin.model.NoticesRemind200ResponseData;
import cc.betteradmin.model.Pagination;
import cc.betteradmin.model.UsersBatchDelete200Response;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import tools.jackson.databind.JsonNode;

/**
 * 公告控制器——实现契约生成的 NoticesApi。
 * 权限位与 Nest 的 @Permissions 一致：管理列表/已读名单 SEARCH、发布 ADD、
 * 编辑/撤回/催办 EDIT、删除 DELETE；mine 与详情为全员消费接口（无权限位）。
 * update 的请求体不做 @Valid、由本类手工校验：生成模型把缺省的 scopeTargets
 * 初始化成空数组且带 @Size(min=1)，会误杀「只改 isTop」的合法请求。
 */
@RestController
public class NoticesController implements NoticesApi {

	private static final Pattern PUBLISH_TIME_PATTERN = Pattern.compile(
			"^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}(:\\d{2}(\\.\\d{1,3})?)?(Z|[+-]\\d{2}:\\d{2})$");

	private final NoticesService noticesService;

	public NoticesController(NoticesService noticesService) {
		this.noticesService = noticesService;
	}

	private static AuthUser currentUser() {
		AuthUser user = OperatorContexts.currentUser();
		if (user == null) {
			throw BusinessException.unauthorized();
		}
		return user;
	}

	private static String currentIp() {
		var attrs = RequestContextHolder.getRequestAttributes();
		if (attrs instanceof ServletRequestAttributes servletAttrs) {
			HttpServletRequest request = servletAttrs.getRequest();
			return ClientIpResolver.trustedIp(request);
		}
		return "";
	}

	/** publishTime 格式校验（Nest DTO 正则）：必须带时区、允许省略秒、小数最多 3 位。 */
	private static void validatePublishTime(JsonNode body) {
		if (body != null && body.has("publishTime") && !body.get("publishTime").isNull()) {
			JsonNode node = body.get("publishTime");
			if (!node.isString() || !PUBLISH_TIME_PATTERN.matcher(node.asText()).matches()) {
				throw BusinessException.validation();
			}
		}
	}

	private static void validateScopeTargets(NoticeCreateRequest req) {
		if (req.getScopeTargets() != null) {
			for (NoticeScope scope : req.getScopeTargets()) {
				if (scope == null || scope.getScopeType() == null || scope.getTargetId() == null) {
					throw BusinessException.validation();
				}
			}
		}
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<NoticesList200Response> noticesList(Integer page, Integer pageSize, String keyword,
			String status, String sort, String order) {
		cc.betteradmin.common.QueryParams.validatePagination();
		cc.betteradmin.common.QueryParams.validateOptionalEnum("status", "draft", "published", "withdrawn");
		cc.betteradmin.common.QueryParams.validateOptionalEnum("order", "asc", "desc");
		var result = noticesService.findAll(page, pageSize, keyword, status, sort, order);
		return ResponseEntity.ok(new NoticesList200Response()
				.data(result.data())
				.pagination(new Pagination()
						.page(result.page())
						.pageSize(result.pageSize())
						.total((int) result.total())));
	}

	@Override
	public ResponseEntity<NoticesList200Response> noticesMine(Integer page, Integer pageSize, String keyword,
			String readStatus) {
		cc.betteradmin.common.QueryParams.validatePagination();
		cc.betteradmin.common.QueryParams.validateOptionalEnum("readStatus", "all", "read", "unread");
		var result = noticesService.findMine(currentUser().getId(), page, pageSize, keyword, readStatus);
		return ResponseEntity.ok(new NoticesList200Response()
				.data(result.data())
				.pagination(new Pagination()
						.page(result.page())
						.pageSize(result.pageSize())
						.total((int) result.total())));
	}

	@Override
	@PreAuthorize("@perm.has('ADD')")
	public ResponseEntity<NoticesCreate200Response> noticesCreate(@Valid NoticeCreateRequest noticeCreateRequest) {
		validatePublishTime(RequestBodies.currentJson());
		validateScopeTargets(noticeCreateRequest);
		return ResponseEntity.ok(new NoticesCreate200Response()
				.data(noticesService.create(noticeCreateRequest, currentUser())));
	}

	@Override
	public ResponseEntity<NoticesCreate200Response> noticesGet(String id) {
		return ResponseEntity.ok(new NoticesCreate200Response()
				.data(noticesService.findVisibleDetail(id, currentUser(), currentIp())));
	}

	@Override
	@PreAuthorize("@perm.has('EDIT')")
	public ResponseEntity<NoticesCreate200Response> noticesUpdate(String id, NoticeUpdateRequest noticeUpdateRequest) {
		JsonNode body = RequestBodies.currentJson();
		validatePublishTime(body);
		if (noticeUpdateRequest == null) {
			throw BusinessException.validation();
		}
		if (noticeUpdateRequest.getTitle() != null && noticeUpdateRequest.getTitle().length() > 50) {
			throw BusinessException.validation();
		}
		if (noticeUpdateRequest.getContent() != null && noticeUpdateRequest.getContent().isEmpty()) {
			throw BusinessException.validation();
		}
		if (RequestBodies.has(body, "scopeTargets")) {
			var targets = noticeUpdateRequest.getScopeTargets();
			if (targets == null || targets.size() < 1 || targets.size() > 100) {
				throw BusinessException.validation();
			}
			for (NoticeScope scope : targets) {
				if (scope == null || scope.getScopeType() == null || scope.getTargetId() == null) {
					throw BusinessException.validation();
				}
			}
		}
		return ResponseEntity.ok(new NoticesCreate200Response()
				.data(noticesService.update(id, noticeUpdateRequest, currentUser(), body)));
	}

	@Override
	@PreAuthorize("@perm.has('DELETE')")
	public ResponseEntity<UsersBatchDelete200Response> noticesDelete(String id) {
		noticesService.remove(id, currentUser());
		return ResponseEntity.ok(new UsersBatchDelete200Response().data(null));
	}

	@Override
	@PreAuthorize("@perm.has('EDIT')")
	public ResponseEntity<NoticesCreate200Response> noticesWithdraw(String id) {
		return ResponseEntity.ok(new NoticesCreate200Response()
				.data(noticesService.withdraw(id, currentUser())));
	}

	@Override
	@PreAuthorize("@perm.has('SEARCH')")
	public ResponseEntity<NoticesReadStats200Response> noticesReadStats(String id, String status, Integer page,
			Integer pageSize) {
		cc.betteradmin.common.QueryParams.validateRequiredEnum("status", "read", "unread");
		cc.betteradmin.common.QueryParams.validatePagination();
		var result = noticesService.findReadStats(id, status, page, pageSize);
		return ResponseEntity.ok(new NoticesReadStats200Response()
				.data(result.data())
				.pagination(new Pagination()
						.page(result.page())
						.pageSize(result.pageSize())
						.total((int) result.total())));
	}

	@Override
	@PreAuthorize("@perm.has('EDIT')")
	public ResponseEntity<NoticesRemind200Response> noticesRemind(String id) {
		var result = noticesService.remind(id, currentUser());
		return ResponseEntity.ok(new NoticesRemind200Response()
				.data(new NoticesRemind200ResponseData().remindedCount(result.remindedCount())));
	}
}
