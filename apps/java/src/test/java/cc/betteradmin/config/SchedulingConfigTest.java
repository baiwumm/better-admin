package cc.betteradmin.config;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.scheduling.config.CronTask;
import org.springframework.scheduling.config.ScheduledTaskRegistrar;
import org.springframework.scheduling.support.CronTrigger;
import org.springframework.scheduling.support.SimpleTriggerContext;

import cc.betteradmin.auth.RefreshTokenCleanupService;
import cc.betteradmin.logs.LogCleanupService;
import cc.betteradmin.notice.NoticesService;

class SchedulingConfigTest {

	private static final String DEFAULT_LOG_CRON = "0 0 3 * * *";
	private static final String DEFAULT_REFRESH_CRON = "0 30 3 * * *";
	private static final String NOTICE_CRON = "0 * * * * *";

	@Test
	void normalizeCronAddsSecondsForNodeFiveFieldExpression() {
		assertEquals("0 0 3 * * *", SchedulingConfig.normalizeCron("0 3 * * *", DEFAULT_LOG_CRON));
		assertEquals("0 15 12 3 * *", SchedulingConfig.normalizeCron(" 15  12 3 * * ", DEFAULT_LOG_CRON));
	}

	@Test
	void normalizeCronKeepsSpringSixFieldExpression() {
		assertEquals("15 30 3 * * *", SchedulingConfig.normalizeCron(" 15 30 3 * * * ", DEFAULT_LOG_CRON));
	}

	@Test
	void normalizeCronFallsBackForBlankOrInvalidExpressions() {
		assertEquals(DEFAULT_LOG_CRON, SchedulingConfig.normalizeCron(null, DEFAULT_LOG_CRON));
		assertEquals(DEFAULT_LOG_CRON, SchedulingConfig.normalizeCron("   ", DEFAULT_LOG_CRON));
		assertEquals(DEFAULT_LOG_CRON, SchedulingConfig.normalizeCron("0 3 * *", DEFAULT_LOG_CRON));
		assertEquals(DEFAULT_LOG_CRON, SchedulingConfig.normalizeCron("0 3 * * * * *", DEFAULT_LOG_CRON));
		assertEquals(DEFAULT_LOG_CRON, SchedulingConfig.normalizeCron("bad 3 * * *", DEFAULT_LOG_CRON));
	}

	@Test
	void configureTasksRegistersExpectedCronTriggersInShanghaiTimeZone() {
		List<CronTask> tasks = registrar(null, mock(LogCleanupService.class),
				mock(RefreshTokenCleanupService.class), mock(NoticesService.class)).getCronTaskList();

		assertEquals(3, tasks.size());
		assertEquals(DEFAULT_LOG_CRON, tasks.get(0).getExpression());
		assertEquals(DEFAULT_REFRESH_CRON, tasks.get(1).getExpression());
		assertEquals(NOTICE_CRON, tasks.get(2).getExpression());
		assertNextExecution(tasks.get(0), "2026-12-30T18:59:00Z", "2026-12-30T19:00:00Z");
		assertNextExecution(tasks.get(1), "2026-12-30T19:29:00Z", "2026-12-30T19:30:00Z");
		assertNextExecution(tasks.get(2), "2026-12-30T18:59:30Z", "2026-12-30T19:00:00Z");
	}

	@Test
	void configureTasksUsesConfiguredCronExpressions() {
		EnvConfig env = mock(EnvConfig.class);
		when(env.envRaw("LOG_CLEANUP_CRON")).thenReturn("10 4 * * *");
		when(env.envRaw("REFRESH_TOKEN_CLEANUP_CRON")).thenReturn("15 5 * * *");

		List<CronTask> tasks = registrar(env, mock(LogCleanupService.class),
				mock(RefreshTokenCleanupService.class), mock(NoticesService.class)).getCronTaskList();

		assertEquals("0 10 4 * * *", tasks.get(0).getExpression());
		assertEquals("0 15 5 * * *", tasks.get(1).getExpression());
	}

	@Test
	void configureTasksRunsEnabledTasks() {
		LogCleanupService logCleanupService = mock(LogCleanupService.class);
		RefreshTokenCleanupService refreshTokenCleanupService = mock(RefreshTokenCleanupService.class);
		NoticesService noticesService = mock(NoticesService.class);
		List<CronTask> tasks = registrar(null, logCleanupService, refreshTokenCleanupService, noticesService)
				.getCronTaskList();

		tasks.forEach(task -> task.getRunnable().run());

		verify(logCleanupService).cleanup();
		verify(refreshTokenCleanupService).cleanup();
		verify(noticesService).publishDueNotices();
	}

	@Test
	void configureTasksSkipsDisabledCleanupTasks() {
		EnvConfig env = mock(EnvConfig.class);
		when(env.envRaw("LOG_CLEANUP_ENABLED")).thenReturn(" false ");
		when(env.envRaw("REFRESH_TOKEN_CLEANUP_ENABLED")).thenReturn("false");
		LogCleanupService logCleanupService = mock(LogCleanupService.class);
		RefreshTokenCleanupService refreshTokenCleanupService = mock(RefreshTokenCleanupService.class);
		NoticesService noticesService = mock(NoticesService.class);
		List<CronTask> tasks = registrar(env, logCleanupService, refreshTokenCleanupService, noticesService)
				.getCronTaskList();

		tasks.forEach(task -> task.getRunnable().run());

		verifyNoInteractions(logCleanupService, refreshTokenCleanupService);
		verify(noticesService).publishDueNotices();
	}

	@Test
	void configureTasksSwallowsTaskFailures() {
		LogCleanupService logCleanupService = mock(LogCleanupService.class);
		RefreshTokenCleanupService refreshTokenCleanupService = mock(RefreshTokenCleanupService.class);
		NoticesService noticesService = mock(NoticesService.class);
		doThrow(new IllegalStateException("log cleanup failed")).when(logCleanupService).cleanup();
		doThrow(new IllegalStateException("refresh cleanup failed")).when(refreshTokenCleanupService).cleanup();
		when(noticesService.publishDueNotices()).thenThrow(new IllegalStateException("notice publish failed"));
		List<CronTask> tasks = registrar(null, logCleanupService, refreshTokenCleanupService, noticesService)
				.getCronTaskList();

		assertDoesNotThrow(() -> tasks.forEach(task -> task.getRunnable().run()));
	}

	private static ScheduledTaskRegistrar registrar(EnvConfig env, LogCleanupService logCleanupService,
			RefreshTokenCleanupService refreshTokenCleanupService, NoticesService noticesService) {
		EnvConfig resolvedEnv = env == null ? mock(EnvConfig.class) : env;
		SchedulingConfig config = new SchedulingConfig(resolvedEnv, logCleanupService, refreshTokenCleanupService,
				noticesService);
		ScheduledTaskRegistrar registrar = new ScheduledTaskRegistrar();
		config.configureTasks(registrar);
		return registrar;
	}

	private static void assertNextExecution(CronTask task, String lastScheduled, String expected) {
		CronTrigger trigger = (CronTrigger) task.getTrigger();
		Instant timestamp = Instant.parse(lastScheduled);
		SimpleTriggerContext context = new SimpleTriggerContext(timestamp, timestamp, timestamp);
		assertEquals(Instant.parse(expected), trigger.nextExecution(context));
	}
}
