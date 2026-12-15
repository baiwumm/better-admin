package cc.betteradmin.notice;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

import cc.betteradmin.api.NotificationsApi;
import cc.betteradmin.common.BusinessException;
import cc.betteradmin.common.OperatorContexts;
import cc.betteradmin.model.NotificationsList200Response;
import cc.betteradmin.model.NotificationsUnreadCount200Response;
import cc.betteradmin.model.Pagination;
import cc.betteradmin.model.UsersBatchDelete200Response;

/**
 * 站内信铃铛控制器——实现契约生成的 NotificationsApi（仅登录态，无权限位）。
 * read-all / {id}/read 在演示模式白名单内（DemoModeFilter 放行，对齐 Nest @DemoAllowed）。
 */
@RestController
public class NotificationsController implements NotificationsApi {

	private final NotificationsService notificationsService;

	public NotificationsController(NotificationsService notificationsService) {
		this.notificationsService = notificationsService;
	}

	private static String currentUserId() {
		String userId = OperatorContexts.currentUserId();
		if (userId == null) {
			throw BusinessException.unauthorized();
		}
		return userId;
	}

	@Override
	public ResponseEntity<NotificationsList200Response> notificationsList(Integer page, Integer pageSize,
			Boolean unreadOnly) {
		cc.betteradmin.common.QueryParams.validatePagination();
		cc.betteradmin.common.QueryParams.validateOptionalEnum("unreadOnly", "true", "false");
		var result = notificationsService.findAll(currentUserId(), page, pageSize, unreadOnly);
		return ResponseEntity.ok(new NotificationsList200Response()
				.data(result.data())
				.pagination(new Pagination()
						.page(result.page())
						.pageSize(result.pageSize())
						.total((int) result.total())));
	}

	@Override
	public ResponseEntity<NotificationsUnreadCount200Response> notificationsUnreadCount() {
		return ResponseEntity.ok(new NotificationsUnreadCount200Response()
				.data(notificationsService.unreadCount(currentUserId())));
	}

	@Override
	public ResponseEntity<UsersBatchDelete200Response> notificationsReadAll() {
		notificationsService.readAll(currentUserId());
		return ResponseEntity.ok(new UsersBatchDelete200Response().data(null));
	}

	@Override
	public ResponseEntity<UsersBatchDelete200Response> notificationsMarkRead(String id) {
		notificationsService.readOne(currentUserId(), id);
		return ResponseEntity.ok(new UsersBatchDelete200Response().data(null));
	}
}
