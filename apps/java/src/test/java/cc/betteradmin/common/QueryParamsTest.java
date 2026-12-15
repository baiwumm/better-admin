package cc.betteradmin.common;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

class QueryParamsTest {

	@AfterEach
	void clear() {
		RequestContextHolder.resetRequestAttributes();
	}

	private static void bind(String name, String... values) {
		MockHttpServletRequest request = new MockHttpServletRequest();
		for (String value : values) {
			request.addParameter(name, value);
		}
		RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
	}

	@Test
	void absentParametersPass() {
		RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(new MockHttpServletRequest()));
		assertDoesNotThrow(QueryParams::validatePagination);
		assertDoesNotThrow(() -> QueryParams.validateOptionalEnum("status", "a", "b"));
	}

	@Test
	void rejectsPageZeroEmptyAndNonNumeric() {
		bind("page", "0");
		assertThrows(BusinessException.class, QueryParams::validatePage);
		bind("page", "");
		assertThrows(BusinessException.class, QueryParams::validatePage);
		bind("page", "abc");
		assertThrows(BusinessException.class, QueryParams::validatePage);
		bind("page", "1");
		assertDoesNotThrow(QueryParams::validatePage);
	}

	@Test
	void enforcesPageSizeWhitelistAndCaseSensitiveEnums() {
		bind("pageSize", "15");
		assertThrows(BusinessException.class, QueryParams::validatePageSize);
		bind("pageSize", "50");
		assertDoesNotThrow(QueryParams::validatePageSize);
		bind("order", "ASC");
		assertThrows(BusinessException.class, () -> QueryParams.validateOptionalEnum("order", "asc", "desc"));
		bind("order", "asc");
		assertDoesNotThrow(() -> QueryParams.validateOptionalEnum("order", "asc", "desc"));
	}
}
