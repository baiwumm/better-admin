import { describe, expect, it } from "vitest";

import {
  formatUtcOffset,
  toISOWithOffset,
  toLocalMinuteInput,
} from "@/lib/notice-datetime";

/** 与服务端 assertPublishTime 同款校验（Next notices-service.ts 的 RFC3339_PATTERN）。 */
const RFC3339_PATTERN =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/** 用 Date 的本地时间分量独立拼出 "YYYY-MM-DDTHH:mm"（不经过被测函数）。 */
function localMinuteOf(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");

  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * 发布时间互转测试。
 * 期望值用本地时间分量构造，不断言偏移量字面量，结果不受运行环境时区影响；
 * 偏移量的各种形态（含负的非整点时区）由 formatUtcOffset 单独覆盖。
 */
describe("notice-datetime", () => {
  describe("toISOWithOffset", () => {
    it("本地分钟值转为带时区偏移的 RFC3339，满足服务端校验", () => {
      // 修复前提交的是无时区的原值，服务端校验必 400（审计 S-2）
      expect(RFC3339_PATTERN.test("2026-12-05T09:30")).toBe(false);

      expect(RFC3339_PATTERN.test(toISOWithOffset("2026-12-05T09:30"))).toBe(
        true,
      );
    });

    it("表示的时刻与用户所选的本地时刻一致", () => {
      expect(new Date(toISOWithOffset("2026-12-05T09:30")).getTime()).toBe(
        new Date(2026, 11, 5, 9, 30).getTime(),
      );
    });

    it("与按本地分量独立拼出的结果逐字相等", () => {
      const date = new Date(2026, 11, 5, 9, 30);
      const offset = Math.abs(date.getTimezoneOffset());
      const pad = (n: number) => String(n).padStart(2, "0");

      expect(toISOWithOffset("2026-12-05T09:30")).toBe(
        `${localMinuteOf(date)}:00${date.getTimezoneOffset() <= 0 ? "+" : "-"}${pad(Math.floor(offset / 60))}:${pad(offset % 60)}`,
      );
    });

    it("空串与非法输入返回空串", () => {
      expect(toISOWithOffset("")).toBe("");
      expect(toISOWithOffset("not-a-date")).toBe("");
    });
  });

  describe("formatUtcOffset", () => {
    it.each([
      [0, "+00:00"],
      [480, "+08:00"],
      [345, "+05:45"],
      [-240, "-04:00"],
      [-210, "-03:30"],
      [-570, "-09:30"],
    ])("%i 分钟 → %s", (offset, expected) => {
      expect(formatUtcOffset(offset)).toBe(expected);
    });
  });

  describe("toLocalMinuteInput", () => {
    it("带时区的 ISO 戳按本地时间还原", () => {
      expect(toLocalMinuteInput("2026-12-05T01:30:00Z")).toBe(
        localMinuteOf(new Date(Date.UTC(2026, 11, 5, 1, 30))),
      );
    });

    it("往返一致：本地值 → ISO → 本地值", () => {
      expect(toLocalMinuteInput(toISOWithOffset("2026-12-05T09:30"))).toBe(
        "2026-12-05T09:30",
      );
    });

    it("空值与非法输入返回空串", () => {
      expect(toLocalMinuteInput(null)).toBe("");
      expect(toLocalMinuteInput(undefined)).toBe("");
      expect(toLocalMinuteInput("not-a-date")).toBe("");
    });
  });
});
