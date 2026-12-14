package cc.betteradmin.common;

import java.security.SecureRandom;

/**
 * nanoid 同型 ID 生成（21 位，默认字母表 A-Za-z0-9_-）。
 *
 * 主键全是 text（nanoid 21 位，计划 §2.2）；Nest 用 nanoid 库生成，Java 端
 * 用等价实现避免新增依赖（AGENTS §18 第 10 条）。ID 只要求唯一性，字母表与
 * 长度保持一致是为了跨端数据观感一致（同一个库、同一套数据）。
 */
public final class Ids {

	private static final String ALPHABET = "useandom-26T198340PX75pxJACKVERYMINDBUSHWOLFGQZbfghjklqvwyzrict";
	private static final int SIZE = 21;
	private static final SecureRandom RANDOM = new SecureRandom();

	private Ids() {
	}

	public static String nextId() {
		StringBuilder sb = new StringBuilder(SIZE);
		for (int i = 0; i < SIZE; i++) {
			sb.append(ALPHABET.charAt(RANDOM.nextInt(ALPHABET.length())));
		}
		return sb.toString();
	}
}
