package cc.betteradmin.config;

import org.jooq.conf.Settings;
import org.springframework.boot.jooq.autoconfigure.DefaultConfigurationCustomizer;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * jOOQ 运行期设置——DDLDatabase 生成的表类带 H2 的 PUBLIC schema 限定，对 PostgreSQL
 * 统一不渲染 schema 限定（全部表走连接 search_path 的 public）。
 *
 * 走 DefaultConfigurationCustomizer 而非 spring.jooq.settings 属性：后者经 JAXB 解析
 * settings.xml，Boot 4 不再自带 JAXB 实现（JaxbNotAvailableException），customizer
 * 直改 DefaultConfiguration 零额外依赖。方言由 Boot 按 JDBC URL 自动判为 POSTGRES。
 */
@Configuration
public class JooqConfig {

	@Bean
	public DefaultConfigurationCustomizer jooqSettingsCustomizer() {
		return configuration -> configuration.settings().setRenderSchema(false);
	}
}
