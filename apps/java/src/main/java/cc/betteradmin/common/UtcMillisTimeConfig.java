package cc.betteradmin.common;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;

import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import tools.jackson.core.JacksonException;
import tools.jackson.core.JsonGenerator;
import tools.jackson.databind.SerializationContext;
import tools.jackson.databind.module.SimpleModule;
import tools.jackson.databind.ser.std.StdSerializer;

/**
 * 时间序列化口径（对齐清单第 1 项）：JSON 里统一 UTC、毫秒精度、Z 结尾；
 * 库里 timestamptz 的微秒在序列化前截断（不是四舍五入）。
 *
 * pgjdbc 返回的 OffsetDateTime 带 JVM 默认区偏移，先归一到 Instant 再截断，
 * 与 JVM 时区无关（对齐清单第 2 项：不依赖默认时区）。反序列化保持 Jackson 3
 * 默认 ISO 解析（秒可省略，与 Nest 的 JS Date 宽松解析同口径）。
 *
 * Boot 4.2 的消息转换器走 Jackson 3（tools.jackson），经 JsonMapperBuilderCustomizer
 * 注入；jjwt 仍依赖 Jackson 2（com.fasterxml），两者共存互不影响。
 */
@Configuration
public class UtcMillisTimeConfig {

	private static final DateTimeFormatter UTC_MILLIS = DateTimeFormatter
			.ofPattern("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'")
			.withZone(java.time.ZoneOffset.UTC);

	@Bean
	public JsonMapperBuilderCustomizer utcMillisCustomizer() {
		SimpleModule module = new SimpleModule("utc-millis");
		module.addSerializer(OffsetDateTime.class, new OffsetDateTimeUtcMillisSerializer());
		module.addSerializer(Instant.class, new InstantUtcMillisSerializer());
		return builder -> builder.addModule(module);
	}

	public static String toUtcMillis(OffsetDateTime value) {
		return value == null ? null : toUtcMillis(value.toInstant());
	}

	public static String toUtcMillis(Instant value) {
		return value == null ? null : UTC_MILLIS.format(value.truncatedTo(ChronoUnit.MILLIS));
	}

	private static final class OffsetDateTimeUtcMillisSerializer extends StdSerializer<OffsetDateTime> {

		private OffsetDateTimeUtcMillisSerializer() {
			super(OffsetDateTime.class);
		}

		@Override
		public void serialize(OffsetDateTime value, JsonGenerator gen, SerializationContext ctxt)
				throws JacksonException {
			gen.writeString(toUtcMillis(value));
		}
	}

	private static final class InstantUtcMillisSerializer extends StdSerializer<Instant> {

		private InstantUtcMillisSerializer() {
			super(Instant.class);
		}

		@Override
		public void serialize(Instant value, JsonGenerator gen, SerializationContext ctxt)
				throws JacksonException {
			gen.writeString(toUtcMillis(value));
		}
	}
}
