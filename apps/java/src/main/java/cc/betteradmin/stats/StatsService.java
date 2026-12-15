package cc.betteradmin.stats;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import org.jooq.DSLContext;
import org.jooq.Field;
import org.jooq.impl.DSL;
import org.springframework.stereotype.Service;

import cc.betteradmin.jooq.tables.Depts;
import cc.betteradmin.jooq.tables.Logs;
import cc.betteradmin.jooq.tables.Notices;
import cc.betteradmin.jooq.tables.Posts;
import cc.betteradmin.jooq.tables.Roles;
import cc.betteradmin.jooq.tables.UserRoles;
import cc.betteradmin.jooq.tables.Users;
import cc.betteradmin.model.StatsKpis;
import cc.betteradmin.model.StatsLogItem;
import cc.betteradmin.model.StatsNoticeItem;
import cc.betteradmin.model.StatsOverview;
import cc.betteradmin.model.StatsRoleSlice;
import cc.betteradmin.model.StatsSeriesPoint;

/**
 * Dashboard 概览统计——与 Nest 的 modules/stats/stats.service.ts 同逻辑（只读聚合）：
 * 全部实时聚合无缓存；序列 date 按 Asia/Shanghai（UTC+8）日界聚合、无数据日补 0；
 * 7 日 KPI 迷你序列与固定 30 日登录趋势；敏感字段不出现在响应结构。
 * 所有日界均显式用 UTC+8 计算，不依赖 JVM 默认时区（对齐清单第 2 项）。
 */
@Service
public class StatsService {

	private static final Users USERS = Users.USERS;
	private static final Logs LOGS = Logs.LOGS;
	private static final Depts DEPTS = Depts.DEPTS;
	private static final Posts POSTS = Posts.POSTS;
	private static final Roles ROLES = Roles.ROLES;
	private static final UserRoles USER_ROLES = UserRoles.USER_ROLES;
	private static final Notices NOTICES = Notices.NOTICES;

	/** 序列聚合时区（契约 v1.11.0 定稿口径：固定 UTC+8，不依赖时区库） */
	private static final ZoneOffset UTC8 = ZoneOffset.ofHours(8);
	private static final long UTC8_OFFSET_MS = 8L * 60 * 60 * 1000;

	private static final int KPI_SERIES_DAYS = 7;
	private static final int TREND_SERIES_DAYS = 30;

	private final DSLContext dsl;

	public StatsService(DSLContext dsl) {
		this.dsl = dsl;
	}

	/** 任意 UTC 时刻 → UTC+8 日界下的 YYYY-MM-DD。 */
	private static String toShanghaiDate(long ms) {
		return Instant.ofEpochMilli(ms).atOffset(UTC8).toLocalDate().toString();
	}

	/** 生成近 n 天的日期序列（UTC+8 日界，含今天，升序）。 */
	private static List<String> lastNDates(int n, long nowMs) {
		String today = toShanghaiDate(nowMs);
		long todayUtcMs = LocalDate.parse(today).atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli();
		List<String> dates = new ArrayList<>(n);
		for (int i = 0; i < n; i++) {
			dates.add(Instant.ofEpochMilli(todayUtcMs + (i - (n - 1)) * 86_400_000L)
					.atZone(ZoneOffset.UTC).toLocalDate().toString());
		}
		return dates;
	}

	/** 日期序列首日 UTC+8 0 点对应的 UTC 时刻。 */
	private static Instant seriesSince(List<String> dates) {
		return LocalDate.parse(dates.get(0)).atStartOfDay(ZoneOffset.UTC).toInstant().minusMillis(UTC8_OFFSET_MS);
	}

	private static OffsetDateTime utc(Instant instant) {
		return OffsetDateTime.ofInstant(instant, ZoneOffset.UTC);
	}

	private List<StatsSeriesPoint> fillSeries(List<String> dates, Map<String, Long> counts) {
		List<StatsSeriesPoint> list = new ArrayList<>(dates.size());
		for (String date : dates) {
			StatsSeriesPoint point = new StatsSeriesPoint();
			point.setDate(LocalDate.parse(date));
			point.setCount(counts.getOrDefault(date, 0L).intValue());
			list.add(point);
		}
		return list;
	}

	public StatsOverview overview() {
		long nowMs = System.currentTimeMillis();
		List<String> kpiDates = lastNDates(KPI_SERIES_DAYS, nowMs);
		List<String> trendDates = lastNDates(TREND_SERIES_DAYS, nowMs);
		Instant trendSince = seriesSince(trendDates);
		Instant kpiSince = seriesSince(kpiDates);
		Instant todayStart = LocalDate.parse(toShanghaiDate(nowMs)).atStartOfDay(ZoneOffset.UTC).toInstant()
				.minusMillis(UTC8_OFFSET_MS);
		OffsetDateTime now = OffsetDateTime.ofInstant(Instant.ofEpochMilli(nowMs), ZoneOffset.UTC);

		long usersTotal = count(USERS, USERS.DELETED_AT.isNull());
		long usersTodayNew = count(USERS, USERS.DELETED_AT.isNull().and(USERS.CREATED_AT.ge(utc(todayStart))));
		long logsTotal = count(LOGS, LOGS.TYPE.eq("operation"));
		long deptsCount = count(DEPTS, DEPTS.DELETED_AT.isNull());
		long postsCount = count(POSTS, POSTS.DELETED_AT.isNull());

		Field<String> logDateExpr = DSL.field(
				"to_char(({0} at time zone 'Asia/Shanghai')::date, 'YYYY-MM-DD')", String.class, LOGS.CREATED_AT);
		var dailyRows = dsl.select(LOGS.TYPE, logDateExpr.as("d"), DSL.count().as("n"))
				.from(LOGS)
				.where(LOGS.TYPE.in("login", "operation").and(LOGS.CREATED_AT.ge(utc(trendSince))))
				.groupBy(LOGS.TYPE, logDateExpr)
				.fetch();
		Map<String, Long> loginDaily = new HashMap<>();
		Map<String, Long> operationDaily = new HashMap<>();
		for (var row : dailyRows) {
			String type = row.get(LOGS.TYPE);
			Map<String, Long> target = "login".equals(type) ? loginDaily : operationDaily;
			target.put(row.get("d", String.class), row.get("n", Long.class));
		}

		Field<String> userDateExpr = DSL.field(
				"to_char(({0} at time zone 'Asia/Shanghai')::date, 'YYYY-MM-DD')", String.class, USERS.CREATED_AT);
		Map<String, Long> usersDaily = new HashMap<>();
		dsl.select(userDateExpr.as("d"), DSL.count().as("n"))
				.from(USERS)
				.where(USERS.DELETED_AT.isNull().and(USERS.CREATED_AT.ge(utc(kpiSince))))
				.groupBy(userDateExpr)
				.fetch()
				.forEach(row -> usersDaily.put(row.get("d", String.class), row.get("n", Long.class)));

		var roleRows = dsl.select(ROLES.CODE, ROLES.NAME, DSL.count(USER_ROLES.USER_ID))
				.from(ROLES)
				.leftJoin(USER_ROLES).on(USER_ROLES.ROLE_ID.eq(ROLES.ID))
				.groupBy(ROLES.CODE, ROLES.NAME, ROLES.SORT)
				.orderBy(ROLES.SORT.asc())
				.fetch();
		List<StatsRoleSlice> roleDistribution = new ArrayList<>();
		for (var row : roleRows) {
			StatsRoleSlice slice = new StatsRoleSlice();
			slice.setRoleCode(row.value1());
			slice.setRoleName(row.value2());
			slice.setCount(((Number) row.value3()).intValue());
			roleDistribution.add(slice);
		}

		var noticeRows = dsl.select(NOTICES.ID, NOTICES.TITLE, NOTICES.PUBLISH_TIME, USERS.DISPLAY_NAME, USERS.AVATAR)
				.from(NOTICES)
				.leftJoin(USERS).on(NOTICES.PUBLISHER_ID.eq(USERS.ID))
				.where(NOTICES.STATUS.eq("published")
						.and(NOTICES.PUBLISH_TIME.le(now))
						.and(NOTICES.DELETED_AT.isNull()))
				.orderBy(NOTICES.PUBLISH_TIME.desc())
				.limit(5)
				.fetch();
		List<StatsNoticeItem> latestNotices = new ArrayList<>();
		for (var row : noticeRows) {
			StatsNoticeItem item = new StatsNoticeItem();
			item.setId(row.value1());
			item.setTitle(row.value2());
			item.setPublishTime(row.value3());
			item.setPublisherName(row.value4());
			item.setPublisherAvatar(row.value5());
			latestNotices.add(item);
		}

		var logRows = dsl.select(LOGS.ID, LOGS.ACTION, USERS.USERNAME, USERS.DISPLAY_NAME, USERS.AVATAR,
				LOGS.CREATED_AT)
				.from(LOGS)
				.leftJoin(USERS).on(USERS.ID.eq(LOGS.USER_ID))
				.where(LOGS.TYPE.eq("operation"))
				.orderBy(LOGS.CREATED_AT.desc())
				.limit(10)
				.fetch();
		List<StatsLogItem> recentLogs = new ArrayList<>();
		for (var row : logRows) {
			StatsLogItem item = new StatsLogItem();
			item.setId(row.value1());
			item.setAction(row.value2());
			item.setUsername(row.value3());
			item.setDisplayName(row.value4());
			item.setAvatar(row.value5());
			item.setCreatedAt(row.value6());
			recentLogs.add(item);
		}

		String today = toShanghaiDate(nowMs);
		String yesterday = toShanghaiDate(nowMs - 86_400_000L);
		StatsKpis kpis = new StatsKpis();
		kpis.setUsersTotal((int) usersTotal);
		kpis.setUsersTodayNew((int) usersTodayNew);
		kpis.setUsersDailyNew(fillSeries(kpiDates, usersDaily));
		kpis.setLoginsToday(loginDaily.getOrDefault(today, 0L).intValue());
		kpis.setLoginsYesterday(loginDaily.getOrDefault(yesterday, 0L).intValue());
		kpis.setLoginsDailyNew(fillSeries(kpiDates, loginDaily));
		kpis.setLogsTotal((int) logsTotal);
		kpis.setLogsToday(operationDaily.getOrDefault(today, 0L).intValue());
		kpis.setLogsDailyNew(fillSeries(kpiDates, operationDaily));
		kpis.setDeptsCount((int) deptsCount);
		kpis.setPostsCount((int) postsCount);

		StatsOverview overview = new StatsOverview();
		overview.setKpis(kpis);
		overview.setLoginTrend(fillSeries(trendDates, loginDaily));
		overview.setRoleDistribution(roleDistribution);
		overview.setLatestNotices(latestNotices);
		overview.setRecentLogs(recentLogs);
		return overview;
	}

	private long count(org.jooq.Table<?> table, org.jooq.Condition condition) {
		Long value = dsl.select(DSL.count()).from(table).where(condition).fetchOne(0, Long.class);
		return value == null ? 0L : value;
	}
}
