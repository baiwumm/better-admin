package cc.betteradmin.common;

import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.cfg.CoercionAction;
import tools.jackson.databind.cfg.CoercionInputShape;
import tools.jackson.databind.type.LogicalType;

/**
 * Jackson 3 宽松标量转换收紧（验收差异 3.5 / 6.1）——对齐 Nest class-validator 的严格类型：
 * Integer/Float/Boolean → String、String/Integer → Boolean、Float → Integer 等
 * 反序列化一律失败，由 GlobalExceptionHandler 映射为 400 VALIDATION_ERROR。
 *
 * 注意：Integer/Float 的 String 形状**保持 Jackson 默认转换**（不要设为 Fail）——
 * Nest 对象 DTO 对数值字段有 `@Type(() => Number)`，`"5"` / `""` 会被转换为 5 / 0
 * 后通过校验（roles/menus/dict-items/org-depts 的 sort 等）；`"abc"` 与 `1.5` 仍失败。
 */
@Configuration
public class JacksonStrictConfig {

	@Bean
	public JsonMapperBuilderCustomizer strictScalarCoercionCustomizer() {
		return builder -> {
			builder.withCoercionConfig(LogicalType.Textual, cfg -> cfg
					.setCoercion(CoercionInputShape.Integer, CoercionAction.Fail)
					.setCoercion(CoercionInputShape.Float, CoercionAction.Fail)
					.setCoercion(CoercionInputShape.Boolean, CoercionAction.Fail));
			// 对 List<String> 等容器元素同样生效
			builder.withCoercionConfig(String.class, cfg -> cfg
					.setCoercion(CoercionInputShape.Integer, CoercionAction.Fail)
					.setCoercion(CoercionInputShape.Float, CoercionAction.Fail)
					.setCoercion(CoercionInputShape.Boolean, CoercionAction.Fail));
			builder.withCoercionConfig(LogicalType.Boolean, cfg -> cfg
					.setCoercion(CoercionInputShape.String, CoercionAction.Fail)
					.setCoercion(CoercionInputShape.Integer, CoercionAction.Fail)
					.setCoercion(CoercionInputShape.Float, CoercionAction.Fail)
					.setCoercion(CoercionInputShape.EmptyString, CoercionAction.Fail));
			// Integer/Float：不设 String/EmptyString→Fail（见类注释）；仅禁止浮点静默截断成整数
			builder.disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT);
		};
	}
}
