package cc.betteradmin.common;

import java.util.List;

import org.springframework.boot.jackson.autoconfigure.JsonMapperBuilderCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import com.fasterxml.jackson.annotation.JsonInclude;

import cc.betteradmin.model.MenuNode;
import cc.betteradmin.model.Role;
import cc.betteradmin.model.RoleReader;

/**
 * 可选回填键的序列化口径（对齐 Nest）：
 *
 * - Role.userCount / Role.readers：只有管理列表接口回填真实值；详情 / 写操作响应不带
 *   （契约里是 optional，漏键合法；不能输出 null 让 integer / array 校验失败）。
 * - MenuNode.children / MenuNode.userPermissions：树接口（含 findOne 的子树）输出；
 *   创建 / 编辑等写操作返回基础节点，不带这两个键（对齐 Nest rowToBase）。
 *
 * 生成模型类无注解，按 mixin 在字段级声明：children 仅在树接口下发；树接口的
 * userPermissions 恒下发（含 null），写操作返回 MenuWriteNode，由覆写 getter 的
 * NON_NULL 注解省略。只影响这两类模型，其他 nullable 必返键（如 description）不受影响。
 */
@Configuration
public class OptionalViewJsonConfig {

	@Bean
	public JsonMapperBuilderCustomizer optionalViewNullOmitCustomizer() {
		return builder -> builder
				.addMixIn(Role.class, RoleOptionalKeysMixin.class)
				.addMixIn(MenuNode.class, MenuNodeOptionalKeysMixin.class);
	}

	abstract static class RoleOptionalKeysMixin {
		@JsonInclude(JsonInclude.Include.NON_NULL)
		public abstract Integer getUserCount();

		@JsonInclude(JsonInclude.Include.NON_NULL)
		public abstract List<RoleReader> getReaders();
	}

	abstract static class MenuNodeOptionalKeysMixin {
		@JsonInclude(JsonInclude.Include.NON_NULL)
		public abstract List<MenuNode> getChildren();

		@JsonInclude(JsonInclude.Include.ALWAYS)
		public abstract String getUserPermissions();
	}
}
