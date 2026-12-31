package cc.betteradmin.config;

import java.time.ZoneId;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.SchedulingConfigurer;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;
import org.springframework.scheduling.config.CronTask;
import org.springframework.scheduling.config.ScheduledTaskRegistrar;
import org.springframework.scheduling.support.CronExpression;
import org.springframework.scheduling.support.CronTrigger;

import cc.betteradmin.auth.RefreshTokenCleanupService;
import cc.betteradmin.logs.LogCleanupService;
import cc.betteradmin.notice.NoticesService;

/**
 * 进程内定时任务——与 Nest 的 @nestjs/schedule 三个 @Cron 对齐（AGENTS 对齐清单第 2 项：
 * 显式锚定 Asia/Shanghai，不依赖服务器/JVM 默认时区）：
 *
 * - 日志清理：LOG_CLEANUP_CRON（默认每日 03:00，Node 5 段写法）与 LOG_CLEANUP_ENABLED；
 * - 刷新令牌清理：REFRESH_TOKEN_CLEANUP_CRON（默认每日 03:30）与 REFRESH_TOKEN_CLEANUP_ENABLED；
 * - 公告定时发布：每分钟扫描到期 draft 公告（固定，不可配）。
 *
 * Node cron 为 5 段（分 时 日 月 周），Spring 为 6 段（秒 分 时 日 月 周）：
 * 环境变量给 5 段时自动补「0 秒」前缀，两边写法通用。
 */
@Configuration
@EnableScheduling
public class SchedulingConfig implements SchedulingConfigurer {

	private static final Logger log = LoggerFactory.getLogger(SchedulingConfig.class);
	private static final ZoneId SHANGHAI = ZoneId.of("Asia/Shanghai");

	private final EnvConfig env;
	private final LogCleanupService logCleanupService;
	private final RefreshTokenCleanupService refreshTokenCleanupService;
	private final NoticesService noticesService;

	public SchedulingConfig(EnvConfig env, LogCleanupService logCleanupService,
			RefreshTokenCleanupService refreshTokenCleanupService, NoticesService noticesService) {
		this.env = env;
		this.logCleanupService = logCleanupService;
		this.refreshTokenCleanupService = refreshTokenCleanupService;
		this.noticesService = noticesService;
	}

	@Bean
	public TaskScheduler taskScheduler() {
		ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
		scheduler.setPoolSize(2);
		scheduler.setThreadNamePrefix("scheduled-");
		// 测试上下文缓存不主动关闭时守护线程不阻塞 JVM 退出；关闭时取消周期任务，
		// 避免 ScheduledThreadPoolExecutor 默认策略把周期任务带过 shutdown 拖慢停机。
		scheduler.setDaemon(true);
		scheduler.setRemoveOnCancelPolicy(true);
		scheduler.setContinueExistingPeriodicTasksAfterShutdownPolicy(false);
		scheduler.setExecuteExistingDelayedTasksAfterShutdownPolicy(false);
		return scheduler;
	}

	/** Node 5 段 cron 补秒前缀；空值、字段数或表达式非法时回退默认（6 段 Spring 写法）。 */
	static String normalizeCron(String raw, String defaultSpringCron) {
		if (raw == null || raw.isBlank()) {
			return defaultSpringCron;
		}
		String trimmed = raw.trim();
		String[] fields = trimmed.split("\\s+");
		String normalized;
		if (fields.length == 5) {
			normalized = "0 " + String.join(" ", fields);
		} else if (fields.length == 6) {
			normalized = String.join(" ", fields);
		} else {
			return defaultSpringCron;
		}
		return CronExpression.isValidExpression(normalized) ? normalized : defaultSpringCron;
	}

	private static boolean notDisabled(String raw) {
		return !"false".equals(raw == null ? null : raw.trim());
	}

	@Override
	public void configureTasks(ScheduledTaskRegistrar registrar) {
		registrar.setTaskScheduler(taskScheduler());

		String logCron = normalizeCron(env.envRaw("LOG_CLEANUP_CRON"), "0 0 3 * * *");
		registrar.addCronTask(new CronTask(() -> {
			if (!notDisabled(env.envRaw("LOG_CLEANUP_ENABLED"))) {
				return;
			}
			try {
				logCleanupService.cleanup();
			} catch (Exception e) {
				log.error("[log-cleanup] 定时清理失败", e);
			}
		}, new CronTrigger(logCron, SHANGHAI)));

		String refreshCron = normalizeCron(env.envRaw("REFRESH_TOKEN_CLEANUP_CRON"), "0 30 3 * * *");
		registrar.addCronTask(new CronTask(() -> {
			if (!notDisabled(env.envRaw("REFRESH_TOKEN_CLEANUP_ENABLED"))) {
				return;
			}
			try {
				refreshTokenCleanupService.cleanup();
			} catch (Exception e) {
				log.error("[refresh-token-cleanup] 定时清理失败", e);
			}
		}, new CronTrigger(refreshCron, SHANGHAI)));

		registrar.addCronTask(new CronTask(() -> {
			try {
				int published = noticesService.publishDueNotices();
				if (published > 0) {
					log.info("[notice-cron] 定时发布完成：{} 条公告已发布", published);
				}
			} catch (Exception e) {
				log.error("[notice-cron] 定时发布失败", e);
			}
		}, new CronTrigger("0 * * * * *", SHANGHAI)));
	}
}
