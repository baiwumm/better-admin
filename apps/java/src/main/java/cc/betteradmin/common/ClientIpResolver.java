package cc.betteradmin.common;

import java.util.ArrayList;
import java.util.List;

import jakarta.servlet.http.HttpServletRequest;

/**
 * 客户端 IP 解析——复刻 Express 的 trust proxy 3 语义（对齐清单第 9 项）。
 *
 * Nest 侧 main.ts: app.set('trust proxy', 3)：真实链路是 client → Cloudflare 边缘 →
 * Render 内部代理 → 本进程，共 3 跳；req.ip = XFF 去掉右侧 3 个可信代理后的第一个条目
 * （XFF 条目数 < 3 时回退 socket 地址）。客户端伪造的 XFF 会被上游保留在最左、真实 IP
 * append 在后，故绝不能用 XFF[0] 做限流 key。限流桶与日志取 IP 都走本解析器。
 *
 * 行内日志（login/logout/api 日志的 ip 列）与 Nest 一致取 XFF[0]（最左原始客户端），
 * 两者口径不同是刻意复刻：见 auth.controller.clientMeta / logging.interceptor。
 */
public final class ClientIpResolver {

	private ClientIpResolver() {
	}

	/** trust proxy 3 语义的 req.ip：XFF >= 3 条取右起第 4 个（倒数第 3 个客户端），否则 socket 地址。 */
	public static String trustedIp(HttpServletRequest request) {
		List<String> xff = forwardedEntries(request);
		if (xff.size() >= 3) {
			return xff.get(xff.size() - 3);
		}
		return request.getRemoteAddr();
	}

	/** XFF[0]（最左条目）：与 Nest 的日志取 IP 口径一致。 */
	public static String leftmostForwardedIp(HttpServletRequest request) {
		List<String> xff = forwardedEntries(request);
		if (!xff.isEmpty()) {
			return xff.get(0);
		}
		return request.getRemoteAddr();
	}

	private static List<String> forwardedEntries(HttpServletRequest request) {
		String header = request.getHeader("X-Forwarded-For");
		List<String> entries = new ArrayList<>();
		if (header == null || header.isBlank()) {
			return entries;
		}
		for (String part : header.split(",")) {
			String trimmed = part.trim();
			if (!trimmed.isEmpty()) {
				entries.add(trimmed);
			}
		}
		return entries;
	}
}
