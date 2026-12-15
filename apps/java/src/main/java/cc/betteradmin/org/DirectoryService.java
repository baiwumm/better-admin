package cc.betteradmin.org;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;

import org.jooq.DSLContext;
import org.jooq.Field;
import org.jooq.impl.DSL;
import org.springframework.stereotype.Service;

import cc.betteradmin.common.org.OrgViews;
import cc.betteradmin.jooq.tables.Users;
import cc.betteradmin.model.DirectoryEntry;

/**
 * 人员通讯录（契约 v1.6.0）——与 Nest 的 modules/org/directory.service.ts 同逻辑：
 * 全员视图实时联查；组织筛选含下级组织（递归 CTE）；缺省在职过滤
 * （employment_status NULL 按在职）；关键词命中 displayName / employeeNo / username。
 */
@Service
public class DirectoryService {

	private static final Users USERS = Users.USERS;

	private static final Set<String> SORTABLE_COLUMNS = Set.of("username", "displayName", "employeeNo", "entryDate",
			"employmentStatus", "createdAt");

	private final DSLContext dsl;
	private final OrgViews orgViews;

	public DirectoryService(DSLContext dsl, OrgViews orgViews) {
		this.dsl = dsl;
		this.orgViews = orgViews;
	}

	public record DirectoryResult(List<DirectoryEntry> data, int page, int pageSize, long total) {
	}

	public DirectoryResult findAll(Integer page, Integer pageSize, String deptId, String keyword,
			String employmentStatus, String sort, String order) {
		int p = page == null || page < 1 ? 1 : page;
		if (pageSize != null && pageSize != 10 && pageSize != 20 && pageSize != 30 && pageSize != 40 && pageSize != 50) {
			throw cc.betteradmin.common.BusinessException.validation();
		}
		int ps = pageSize == null ? 10 : pageSize;

		org.jooq.Condition where = USERS.DELETED_AT.isNull();
		if ("resigned".equals(employmentStatus)) {
			where = where.and(USERS.EMPLOYMENT_STATUS.eq("resigned"));
		} else if (!"all".equals(employmentStatus)) {
			// 缺省 employed：显式在职或存量 NULL
			where = where.and(USERS.EMPLOYMENT_STATUS.isNull().or(USERS.EMPLOYMENT_STATUS.eq("employed")));
		}
		if (deptId != null) {
			where = where.and(USERS.DEPT_ID.in(orgViews.collectDeptSubtreeIds(deptId)));
		}
		String normalizedKeyword = keyword == null ? null : keyword.trim();
		if (normalizedKeyword != null && !normalizedKeyword.isEmpty()) {
			String pattern = "%" + normalizedKeyword + "%";
			where = where.and(DSL.condition("{0} ILIKE {1} OR {2} ILIKE {3} OR {4} ILIKE {5}",
					USERS.DISPLAY_NAME, DSL.val(pattern), USERS.EMPLOYEE_NO, DSL.val(pattern), USERS.USERNAME, DSL.val(pattern)));
		}

		long total = dsl.select(DSL.count())
				.from(USERS)
				.where(where)
				.fetchOne(0, long.class);

		// 排序白名单避免注入；默认创建时间降序；次级 createdAt + id 兜底（主列 createdAt 时省略次级）
		String sortCol = sort != null && SORTABLE_COLUMNS.contains(sort) ? sort : "createdAt";
		boolean asc = "asc".equals(order);
		Field<?> primary = switch (sortCol) {
			case "username" -> USERS.USERNAME;
			case "displayName" -> USERS.DISPLAY_NAME;
			case "employeeNo" -> USERS.EMPLOYEE_NO;
			case "entryDate" -> USERS.ENTRY_DATE;
			case "employmentStatus" -> USERS.EMPLOYMENT_STATUS;
			default -> USERS.CREATED_AT;
		};
		List<org.jooq.OrderField<?>> orderBy = new ArrayList<>();
		orderBy.add(asc ? primary.asc() : primary.desc());
		if (!"createdAt".equals(sortCol)) {
			orderBy.add(USERS.CREATED_AT.desc());
		}
		orderBy.add(USERS.ID.desc());

		var rows = dsl.select(USERS.ID, USERS.USERNAME, USERS.DISPLAY_NAME, USERS.AVATAR, USERS.EMPLOYEE_NO,
				USERS.PHONE, USERS.EMAIL, USERS.ENTRY_DATE, USERS.EMPLOYMENT_STATUS)
				.from(USERS)
				.where(where)
				.orderBy(orderBy)
				.limit(ps)
				.offset((long) (p - 1) * ps)
				.fetch();

		Map<String, OrgViews.DirectoryExtras> extrasMap = orgViews.loadDirectoryExtras(rows.map(r -> r.value1()));
		List<DirectoryEntry> data = rows.stream().map(r -> {
			var extras = extrasMap.get(r.value1());
			DirectoryEntry entry = new DirectoryEntry();
			entry.setId(r.value1());
			entry.setUsername(r.value2());
			entry.setDisplayName(r.value3());
			entry.setAvatar(r.value4());
			entry.setEmployeeNo(r.value5());
			entry.setDeptId(extras == null ? null : extras.deptId());
			entry.setDeptPath(extras == null ? null : extras.deptPath());
			entry.setMainPostId(extras == null ? null : extras.mainPostId());
			entry.setMainPostName(extras == null ? null : extras.mainPostName());
			entry.setPhone(r.value6());
			entry.setEmail(r.value7());
			entry.setEntryDate(r.value8());
			entry.setEmploymentStatus(OrgViews.normalizeEmploymentStatus(r.value9()).equals("resigned")
					? DirectoryEntry.EmploymentStatusEnum.RESIGNED
					: DirectoryEntry.EmploymentStatusEnum.EMPLOYED);
			return entry;
		}).toList();
		return new DirectoryResult(data, p, ps, total);
	}
}
