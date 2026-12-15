package cc.betteradmin.notice;

import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.List;

import org.jooq.Condition;
import org.jooq.DSLContext;
import org.jooq.impl.DSL;
import org.springframework.stereotype.Service;

import cc.betteradmin.common.BusinessException;
import cc.betteradmin.jooq.tables.Notifications;
import cc.betteradmin.jooq.tables.records.NotificationsRecord;
import cc.betteradmin.model.Notification;
import cc.betteradmin.model.UnreadCount;

/**
 * 站内信铃铛——与 Nest 的 modules/notice/notifications.service.ts 同逻辑：
 * 仅登录态（无权限位），读取范围严格限定 recipient_id = 当前用户；
 * 列表按 created_at DESC, id DESC 稳定排序；单条已读仅限本人且幂等（非本人静默成功）。
 */
@Service
public class NotificationsService {

	private static final Notifications NOTIFICATIONS = Notifications.NOTIFICATIONS;

	private final DSLContext dsl;

	public NotificationsService(DSLContext dsl) {
		this.dsl = dsl;
	}

	private void assertPageSize(Integer pageSize) {
		if (pageSize != null && pageSize != 10 && pageSize != 20 && pageSize != 30 && pageSize != 40 && pageSize != 50) {
			throw BusinessException.validation();
		}
	}

	private Notification toView(NotificationsRecord row) {
		Notification view = new Notification();
		view.setId(row.getId());
		view.setType(Notification.TypeEnum.fromValue(row.getType()));
		view.setTitle(row.getTitle());
		view.setContent(row.getContent());
		view.setLink(row.getLink());
		view.setReadAt(row.getReadAt());
		view.setCreatedAt(row.getCreatedAt());
		return view;
	}

	public record ListResult(List<Notification> data, int page, int pageSize, long total) {
	}

	public ListResult findAll(String userId, Integer page, Integer pageSize, Boolean unreadOnly) {
		int p = page == null || page < 1 ? 1 : page;
		int ps = pageSize == null ? 10 : pageSize;
		assertPageSize(pageSize);
		List<Condition> conditions = new ArrayList<>();
		conditions.add(NOTIFICATIONS.RECIPIENT_ID.eq(userId));
		if (Boolean.TRUE.equals(unreadOnly)) {
			conditions.add(NOTIFICATIONS.READ_AT.isNull());
		}
		Condition where = DSL.and(conditions);
		long total = dsl.select(DSL.count()).from(NOTIFICATIONS).where(where).fetchOne(0, long.class);
		var rows = dsl.selectFrom(NOTIFICATIONS)
				.where(where)
				.orderBy(NOTIFICATIONS.CREATED_AT.desc(), NOTIFICATIONS.ID.desc())
				.limit(ps)
				.offset((long) (p - 1) * ps)
				.fetch();
		return new ListResult(rows.stream().map(this::toView).toList(), p, ps, total);
	}

	public UnreadCount unreadCount(String userId) {
		long count = dsl.select(DSL.count())
				.from(NOTIFICATIONS)
				.where(NOTIFICATIONS.RECIPIENT_ID.eq(userId).and(NOTIFICATIONS.READ_AT.isNull()))
				.fetchOne(0, long.class);
		return new UnreadCount().count((int) count);
	}

	/** 全部已读。 */
	public Void readAll(String userId) {
		dsl.update(NOTIFICATIONS)
				.set(NOTIFICATIONS.READ_AT, OffsetDateTime.now())
				.where(NOTIFICATIONS.RECIPIENT_ID.eq(userId).and(NOTIFICATIONS.READ_AT.isNull()))
				.execute();
		return null;
	}

	/** 单条已读（仅限本人通知；非本人或已读静默幂等返回）。 */
	public Void readOne(String userId, String id) {
		dsl.update(NOTIFICATIONS)
				.set(NOTIFICATIONS.READ_AT, OffsetDateTime.now())
				.where(NOTIFICATIONS.ID.eq(id)
						.and(NOTIFICATIONS.RECIPIENT_ID.eq(userId))
						.and(NOTIFICATIONS.READ_AT.isNull()))
				.execute();
		return null;
	}
}
