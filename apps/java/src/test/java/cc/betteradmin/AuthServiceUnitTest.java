package cc.betteradmin;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

import cc.betteradmin.auth.AuthService;

class AuthServiceUnitTest {

	@Test
	void tokenVersionUsesNumericComparisonBeyondIntegerCache() {
		assertTrue(AuthService.versionMatches(null, 0));
		assertTrue(AuthService.versionMatches(0, 0));
		assertTrue(AuthService.versionMatches(127, 127));
		assertTrue(AuthService.versionMatches(128, 128));
		assertTrue(AuthService.versionMatches(200, 200));
		assertTrue(AuthService.versionMatches(Integer.valueOf(200), Integer.valueOf(200)));
		assertFalse(AuthService.versionMatches(200, 199));
		// 128 超出 Integer 缓存（-128..127），值相等仍必须匹配（修复前引用比较为 false）
		assertTrue(AuthService.versionMatches(128, Integer.valueOf(128)));
	}
}
