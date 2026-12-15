package cc.betteradmin.common;

import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.fasterxml.jackson.annotation.JsonInclude;

import cc.betteradmin.model.Notice;

/**
 * 公告列表序列化：content 为空时省略该键（对齐 Nest 列表接口 `content: undefined` 的
 * JSON 输出——契约 Notice.content 可选但不可空，输出 null 会被契约 schema 拒绝；
 * 只对 Notice 的 content 单字段生效，其余 nullable 必返键不受影响）。
 */
@Configuration
public class NoticeJsonConfig {

	@Bean
	public JsonMapperBuilderCustomizer noticeContentNullOmitCustomizer() {
		return builder -> builder.addMixIn(Notice.class, NoticeContentMixin.class);
	}

	abstract static class NoticeContentMixin {
		@JsonInclude(JsonInclude.Include.NON_NULL)
		public abstract String getContent();
	}
}
