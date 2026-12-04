import {
  type CalendarDateTime,
  getLocalTimeZone,
} from "@internationalized/date";

/** 公告发布时间表单值与 RFC3339 服务端值互转的纯函数。 */

/**
 * 时区偏移（分钟）→ "±HH:MM"。
 * 负偏移先取绝对值再拆小时与分钟，避免 UTC-03:30 被写成 -04:30。
 */
export function formatUtcOffset(offsetMinutes: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);

  return `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** DateValue 本地墙钟 → 带本地时区偏移的 ISO 时间戳。 */
export function toISOWithOffset(value: CalendarDateTime): string {
  const d = value.toDate(getLocalTimeZone());
  const pad = (n: number) => String(Math.abs(n)).padStart(2, "0");

  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:00` +
    formatUtcOffset(-d.getTimezoneOffset())
  );
}
