package cc.betteradmin.system;

import java.lang.management.ManagementFactory;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.temporal.ChronoUnit;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.RestController;

import cc.betteradmin.api.SystemApi;
import cc.betteradmin.common.UtcMillisTimeConfig;
import cc.betteradmin.model.GetHealth200Response;
import cc.betteradmin.model.GetHealth200ResponseData;

/**
 * GET /api/health — 存活探针：无鉴权、无数据库访问（Nest 的 health.controller.ts 同口径）。
 * 存在理由是 Render 免费层 15 分钟不活跃即休眠，需要外部定时器 ping 保活；
 * 本端点必须保证零依赖：不查库、不写日志，进程活着就返回 200。
 */
@RestController
public class SystemController implements SystemApi {

	@Override
	public ResponseEntity<GetHealth200Response> getHealth() {
		long uptimeSeconds = ManagementFactory.getRuntimeMXBean().getUptime() / 1000;
		GetHealth200ResponseData data = new GetHealth200ResponseData()
				.status(GetHealth200ResponseData.StatusEnum.OK)
				.uptimeSeconds((int) uptimeSeconds)
				// 与 Nest 的 new Date().toISOString() 一致：UTC 毫秒精度 Z 结尾
				.timestamp(OffsetDateTime.ofInstant(Instant.now().truncatedTo(ChronoUnit.MILLIS), java.time.ZoneOffset.UTC));
		return ResponseEntity.ok(new GetHealth200Response().data(data));
	}
}
