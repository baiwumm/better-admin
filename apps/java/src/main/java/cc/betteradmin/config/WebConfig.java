package cc.betteradmin.config;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.PathMatchConfigurer;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.util.pattern.PathPatternParser;

import cc.betteradmin.common.ApiLoggingInterceptor;
import cc.betteradmin.logs.LogsWriter;

/**
 * Spring MVC 配置：
 * - 路由大小写不敏感（对齐 Express 默认行为，验收差异 3.6）；
 * - 注册 API 访问日志拦截器（替代原 servlet 过滤器，验收差异 4.1）。
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {

	private final LogsWriter logsWriter;

	public WebConfig(LogsWriter logsWriter) {
		this.logsWriter = logsWriter;
	}

	@Override
	public void configurePathMatch(PathMatchConfigurer configurer) {
		PathPatternParser parser = new PathPatternParser();
		parser.setCaseSensitive(false);
		configurer.setPatternParser(parser);
	}

	@Override
	public void addInterceptors(InterceptorRegistry registry) {
		registry.addInterceptor(new ApiLoggingInterceptor(logsWriter)).addPathPatterns("/**");
	}
}
