package cc.betteradmin.auth;

import java.time.OffsetDateTime;
import java.util.List;

import org.jooq.DSLContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import cc.betteradmin.jooq.tables.RefreshTokens;

/**
 * refresh_tokens 过期行定时清理——与 Nest 的 auth/refresh-token-cleanup.service.ts 同逻辑：
 * 分批（每批 1000）删除 expires_at 已过的托管行；失败仅打印不抛出。
 */
@Service
public class RefreshTokenCleanupService {

	private static final Logger log = LoggerFactory.getLogger(RefreshTokenCleanupService.class);
	private static final RefreshTokens REFRESH_TOKENS = RefreshTokens.REFRESH_TOKENS;
	private static final int DELETE_CHUNK_SIZE = 1000;

	private final DSLContext dsl;

	public RefreshTokenCleanupService(DSLContext dsl) {
		this.dsl = dsl;
	}

	public int cleanup() {
		OffsetDateTime now = OffsetDateTime.now();
		int deleted = 0;
		try {
			for (;;) {
				List<String> ids = dsl.select(REFRESH_TOKENS.ID)
						.from(REFRESH_TOKENS)
						.where(REFRESH_TOKENS.EXPIRES_AT.lt(now))
						.limit(DELETE_CHUNK_SIZE)
						.fetch(REFRESH_TOKENS.ID);
				if (ids.isEmpty()) {
					break;
				}
				dsl.deleteFrom(REFRESH_TOKENS).where(REFRESH_TOKENS.ID.in(ids)).execute();
				deleted += ids.size();
				if (ids.size() < DELETE_CHUNK_SIZE) {
					break;
				}
			}
		} catch (Exception e) {
			log.error("[refresh-token-cleanup] 清理失败（已删 {} 条）", deleted, e);
			return 0;
		}
		if (deleted > 0) {
			log.info("[refresh-token-cleanup] 已清理 {} 条过期刷新令牌", deleted);
		}
		return deleted;
	}
}
