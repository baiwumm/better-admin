package cc.betteradmin.common;

import java.util.ArrayList;
import java.util.List;

import jakarta.servlet.http.HttpServletRequest;

/**
 * 客户端 IP 解析——复刻 Express 的 trust proxy 3 语义（对齐清单第 9 项 / 验收差异 3.8）：
 * Nest 侧 main.ts: app.set('trust proxy', 3)：req.ip = XFF 去掉右侧至多 3 个可信代理后的
 * 第一个条目；XFF 不足 3 条时取 XFF[0]，XFF 为空才回退 socket 地址（此前实现 <3 条回退
 * socket 与 Express 不一致）。客户端伪造的 XFF 会被上游保留在最左、真实 IP append 在后，
 * 故绝不能用 XFF[0] 做限流 key（仅伪造链不足 3 条时 Express 语义本就取它）。
 *
 * 行级日志（login/logout/api/error 日志的 ip 列）同样取 trustedIp（与限流同口径）；
 * XFF[0] 由客户端自行写入、可伪造，仅保留 leftmostForwardedIp 供历史 / 排查参考。
 */
public final class ClientIpResolver {

	private ClientIpResolver() {
	}

	/** trust proxy 3 语义的 req.ip：XFF 非空取 max(0, size-3)，否则 socket 地址。 */
	public static String trustedIp(HttpServletRequest request) {
		List<String> xff = forwardedEntries(request);
		if (!xff.isEmpty()) {
			return xff.get(Math.max(0, xff.size() - 3));
		}
		return request.getRemoteAddr();
	}

	/** XFF[0]（最左条目）：仅供排查原始转发链，不能用于审计行级 IP 或限流 key。 */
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
