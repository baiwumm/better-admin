package cc.betteradmin.common;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;

import org.junit.jupiter.api.Test;

class UtcMillisTimeConfigTest {

	@Test
	void formatsWholeSecondsWithThreeDigitMillis() {
		assertEquals("2026-12-15T02:00:00.000Z",
				UtcMillisTimeConfig.toUtcMillis(OffsetDateTime.parse("2026-12-15T10:00:00+08:00")));
	}

	@Test
	void truncatesMicrosToMillisWithoutRounding() {
		assertEquals("2026-12-15T02:00:00.123Z",
				UtcMillisTimeConfig.toUtcMillis(Instant.parse("2026-12-15T02:00:00.123900Z")));
		assertEquals("2026-12-15T02:00:00.999Z",
				UtcMillisTimeConfig.toUtcMillis(OffsetDateTime.of(2026, 12, 15, 2, 0, 0, 999_999_000, ZoneOffset.UTC)));
	}
}
