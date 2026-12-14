package cc.betteradmin.logs;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.jooq.DSLContext;
import org.jooq.impl.DSL;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import cc.betteradmin.common.ApiError;
import cc.betteradmin.common.BusinessException;
import cc.betteradmin.common.Ids;
import cc.betteradmin.jooq.tables.Logs;
import cc.betteradmin.jooq.tables.Users;
import cc.betteradmin.model.Log;

/**
 * 日志领域服务——与 Nest 的 modules/logs/logs.service.ts 同逻辑：
 * 列表仅搜 action 列（契约注明不匹配 message/detail）、操作人摘要 left join（软删除
 * 用户仍回显）、创建时间降序 + id 兜底、批量删除 200 上限 + 全有全无。
 */
@Service
public class LogsService {

	/** 单次批量删除上限（v1.4.8），超限 400 VALIDATION_ERROR。 */
	public static final int BATCH_DELETE_MAX_IDS = 200;

	private static final Logs LOGS = Logs.LOGS;
	private static final Users USERS = Users.USERS;

	private final DSLContext dsl;
	private final LogsWriter logsWriter;

	public LogsService(DSLContext dsl, LogsWriter logsWriter) {
		this.dsl = dsl;
		this.logsWriter = logsWriter;
	}

	private void assertPageSize(Integer pageSize) {
		if (pageSize != null && pageSize != 10 && pageSize != 20 && pageSize != 30 && pageSize != 40 && pageSize != 50) {
			throw BusinessException.validation();
		}
	}

	/** 联表查询行 → Log 视图（detail 的 jsonb 文本解析回对象，双层编码不发生）。 */
	private Log toView(org.jooq.Record row) {
		Log view = new Log();
		view.setId(row.get(LOGS.ID));
		view.setType(Log.TypeEnum.fromValue(row.get(LOGS.TYPE)));
		view.setUserId(row.get(LOGS.USER_ID));
		view.setUsername(row.get(USERS.USERNAME));
		view.setDisplayName(row.get(USERS.DISPLAY_NAME));
		view.setEmail(row.get(USERS.EMAIL));
		view.setAvatar(row.get(USERS.AVATAR));
		view.setAction(row.get(LOGS.ACTION));
		view.setIp(row.get(LOGS.IP));
		view.setUserAgent(row.get(LOGS.USER_AGENT));
		view.setDetail(parseDetail(row.get(LOGS.DETAIL)));
		view.setCreatedAt(row.get(LOGS.CREATED_AT));
		return view;
	}

	private Object parseDetail(String json) {
		if (json == null || json.isEmpty()) {
			return null;
		}
		try {
			return new tools.jackson.databind.ObjectMapper().readValue(json, Object.class);
		} catch (Exception e) {
			return json;
		}
	}

	public record ListResult(List<Log> data, int page, int pageSize, long total) {
	}

	public ListResult list(Integer page, Integer pageSize, String type, String search) {
		int p = page == null || page < 1 ? 1 : page;
		int ps = pageSize == null ? 10 : pageSize;
		assertPageSize(pageSize);
		if (type != null && !type.isBlank()
				&& !List.of("operation", "login", "api", "error").contains(type)) {
			throw BusinessException.validation();
		}
		List<org.jooq.Condition> conditions = new ArrayList<>();
		if (type != null && !type.isBlank()) {
			conditions.add(LOGS.TYPE.eq(type));
		}
		String normalizedSearch = search == null ? null : search.trim();
		if (normalizedSearch != null && !normalizedSearch.isEmpty()) {
			conditions.add(DSL.condition("{0} ILIKE {1}", LOGS.ACTION, DSL.val("%" + normalizedSearch + "%")));
		}
		org.jooq.Condition where = conditions.isEmpty() ? DSL.noCondition() : DSL.and(conditions);

		long total = dsl.select(DSL.count()).from(LOGS).where(where).fetchOne(0, long.class);

		var rows = dsl.select(LOGS.ID, LOGS.TYPE, LOGS.USER_ID, USERS.USERNAME, USERS.DISPLAY_NAME, USERS.EMAIL,
				USERS.AVATAR, LOGS.ACTION, LOGS.IP, LOGS.USER_AGENT, LOGS.DETAIL, LOGS.CREATED_AT)
				.from(LOGS)
				// 操作人摘要：软删除用户仍回显（历史记录）
				.leftJoin(USERS).on(LOGS.USER_ID.eq(USERS.ID))
				.where(where)
				.orderBy(LOGS.CREATED_AT.desc(), LOGS.ID.desc())
				.limit(ps)
				.offset((long) (p - 1) * ps)
				.fetch();

		return new ListResult(rows.stream().map(this::toView).toList(), p, ps, total);
	}

	public Log findOne(String id) {
		var rows = dsl.select(LOGS.ID, LOGS.TYPE, LOGS.USER_ID, USERS.USERNAME, USERS.DISPLAY_NAME, USERS.EMAIL,
				USERS.AVATAR, LOGS.ACTION, LOGS.IP, LOGS.USER_AGENT, LOGS.DETAIL, LOGS.CREATED_AT)
				.from(LOGS)
				.leftJoin(USERS).on(LOGS.USER_ID.eq(USERS.ID))
				.where(LOGS.ID.eq(id))
				.limit(1)
				.fetch();
		if (rows.isEmpty()) {
			throw new BusinessException(404, "LOG_NOT_FOUND", "日志不存在");
		}
		return toView(rows.get(0));
	}

	@Transactional
	public Void remove(String id, String operatorId) {
		var existing = dsl.selectFrom(LOGS).where(LOGS.ID.eq(id)).fetchOne();
		if (existing == null) {
			throw new BusinessException(404, "LOG_NOT_FOUND", "日志不存在");
		}
		dsl.deleteFrom(LOGS).where(LOGS.ID.eq(id)).execute();
		try {
			logsWriter.recordOperationLog("log.delete", operatorId,
					"{\"id\":\"" + id.replace("\"", "") + "\"}");
		} catch (Exception ignored) {
			// best-effort
		}
		return null;
	}

	/** 批量删除：任一 ID 无效即整体拒绝（全有全无）；超 200 个 400 VALIDATION_ERROR。 */
	@Transactional
	public Void batchRemove(List<String> ids, String operatorId) {
		if (ids.isEmpty()) {
			throw new BusinessException(400, "INVALID_OPERATION", "未提供有效的日志 ID");
		}
		if (ids.size() > BATCH_DELETE_MAX_IDS) {
			throw new BusinessException(400, "VALIDATION_ERROR", "日志 ID 单次最多 " + BATCH_DELETE_MAX_IDS + " 个");
		}
		Set<String> existing = new HashSet<>(dsl.select(LOGS.ID).from(LOGS).where(LOGS.ID.in(ids)).fetch(LOGS.ID));
		List<String> invalid = ids.stream().filter(id -> !existing.contains(id)).toList();
		if (!invalid.isEmpty()) {
			throw new BusinessException(400, "INVALID_OPERATION", "部分日志 ID 无效");
		}
		dsl.deleteFrom(LOGS).where(LOGS.ID.in(ids)).execute();
		try {
			StringBuilder json = new StringBuilder("{\"ids\":[");
			for (int i = 0; i < ids.size(); i++) {
				if (i > 0) {
					json.append(',');
				}
				json.append('"').append(ids.get(i).replace("\"", "")).append('"');
			}
			json.append("]}");
			logsWriter.recordOperationLog("log.batch_delete", operatorId, json.toString());
		} catch (Exception ignored) {
			// best-effort
		}
		return null;
	}
}
