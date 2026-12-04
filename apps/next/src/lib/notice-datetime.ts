/**
 * 公告发布时间的表单值与服务端值互转（公告表单 DatePicker 专用）。
 *
 * 表单值是 DatePicker minute 粒度的本地 "YYYY-MM-DDTHH:mm"（无秒、无时区），
 * 服务端契约要求 publishTime 为带时区的 RFC3339（format: date-time）。
 */

/** ISO 时间戳 → 本地 "YYYY-MM-DDTHH:mm"（DatePicker minute 粒度的受控值） */
export function toLocalMinuteInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);

  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");

  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * 时区偏移（分钟）→ "±HH:MM"。
 * 负偏移先取绝对值再拆小时与分钟：直接对 -3.5 小时取 floor 会得到 -4，
 * UTC-03:30 这类时区会被写成 -04:30。
 */
export function formatUtcOffset(offsetMinutes: number): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const abs = Math.abs(offsetMinutes);

  return `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/**
 * DatePicker 本地值 → 带本地时区偏移的 ISO 时间戳。
 * 无时区的 "YYYY-MM-DDTHH:mm" 会被服务端按**服务器时区**解释，
 * 服务器与用户时区不一致时定时发布时间漂移（契约 format: date-time 要求 RFC3339）。
 */
export function toISOWithOffset(localMinute: string): string {
  if (!localMinute) return "";
  const d = new Date(localMinute);

  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(Math.abs(n)).padStart(2, "0");

  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
    `T${pad(d.getHours())}:${pad(d.getMinutes())}:00` +
    formatUtcOffset(-d.getTimezoneOffset())
  );
}
