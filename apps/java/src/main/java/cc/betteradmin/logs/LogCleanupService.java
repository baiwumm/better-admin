package cc.betteradmin.logs;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import org.jooq.DSLContext;
import org.jooq.impl.DSL;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import cc.betteradmin.common.UtcMillisTimeConfig;
import cc.betteradmin.config.EnvConfig;
import cc.betteradmin.jooq.tables.Logs;
import tools.jackson.databind.ObjectMapper;

/**
 * 日志定时清理——与 Nest 的 modules/logs/log-cleanup.service.ts 同逻辑：
 * 全部日志 type 统一保留 30 天（LOG_RETENTION_DAYS 覆盖，须正整数，非法回退默认）；
 * 跳过 faker 布景日志（detail.seed === true）；按批 1000 条循环删除；
 * 失败仅打印不抛出；成功写一条 operation 日志（action=log.cleanup，userId 为 null）。
 */
@Service
public class LogCleanupService {

	private static final Logger log = LoggerFactory.getLogger(LogCleanupService.class);
	private static final Logs LOGS = Logs.LOGS;
	private static final int DELETE_CHUNK_SIZE = 1000;
	private static final int RETENTION_DAYS_DEFAULT = 30;

	private final DSLContext dsl;
	private final EnvConfig env;
	private final LogsWriter logsWriter;
	private final ObjectMapper objectMapper = new ObjectMapper();

	public LogCleanupService(DSLContext dsl, EnvConfig env, LogsWriter logsWriter) {
		this.dsl = dsl;
		this.env = env;
		this.logsWriter = logsWriter;
	}

	int resolveRetentionDays() {
		String raw = env.envRaw("LOG_RETENTION_DAYS");
		if (raw == null || raw.isBlank()) {
			return RETENTION_DAYS_DEFAULT;
		}
		try {
			int parsed = Integer.parseInt(raw.trim());
			return parsed > 0 ? parsed : RETENTION_DAYS_DEFAULT;
		} catch (NumberFormatException e) {
			return RETENTION_DAYS_DEFAULT;
		}
	}

	public int cleanup() {
		return cleanup(resolveRetentionDays());
	}

	public int cleanup(int retentionDays) {
		Instant cutoffInstant = Instant.ofEpochMilli(System.currentTimeMillis() - retentionDays * 86_400_000L);
		OffsetDateTime cutoff = OffsetDateTime.ofInstant(cutoffInstant, ZoneOffset.UTC);
		int deleted = 0;
		try {
			for (;;) {
				List<String> ids = dsl.select(LOGS.ID)
						.from(LOGS)
						.where(LOGS.CREATED_AT.lt(cutoff))
						.and(DSL.condition("coalesce({0}->>'seed', '') <> 'true'", LOGS.DETAIL))
						.limit(DELETE_CHUNK_SIZE)
						.fetch(LOGS.ID);
				if (ids.isEmpty()) {
					break;
				}
				dsl.deleteFrom(LOGS).where(LOGS.ID.in(ids)).execute();
				deleted += ids.size();
				if (ids.size() < DELETE_CHUNK_SIZE) {
					break;
				}
			}
		} catch (Exception e) {
			log.error("[log-cleanup] 清理失败（已删 {} 条，截止 {}）", deleted, cutoffInstant, e);
			return 0;
		}
		if (deleted == 0) {
			return 0;
		}
		log.info("[log-cleanup] 已清理 {} 条日志（保留 {} 天，截止 {}）", deleted, retentionDays, cutoffInstant);
		try {
			Map<String, Object> detail = new LinkedHashMap<>();
			detail.put("deleted", deleted);
			detail.put("retentionDays", retentionDays);
			detail.put("cutoff", UtcMillisTimeConfig.toUtcMillis(cutoffInstant));
			logsWriter.recordOperationLog("log.cleanup", null, objectMapper.writeValueAsString(detail));
		} catch (Exception e) {
			log.error("[log-cleanup] 写入清理日志失败", e);
		}
		return deleted;
	}
}
