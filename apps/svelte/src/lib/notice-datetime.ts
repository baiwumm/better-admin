/** 公告发布时间表单值与 RFC3339 服务端值互转的纯函数（对齐 React 端 lib/notice-datetime.ts）。 */

/**
 * 时区偏移（分钟）→ "±HH:MM"。
 * 负偏移先取绝对值再拆小时与分钟，避免 UTC-03:30 被写成 -04:30。
 */
export function formatUtcOffset(offsetMinutes: number): string {
	const pad = (n: number) => String(n).padStart(2, '0');
	const sign = offsetMinutes >= 0 ? '+' : '-';
	const abs = Math.abs(offsetMinutes);

	return `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}

/** 表单本地分钟值 → 带本地时区偏移的 ISO 时间戳。 */
export function toISOWithOffset(localMinute: string): string {
	if (!localMinute) return '';
	const d = new Date(localMinute);

	if (Number.isNaN(d.getTime())) return '';
	const pad = (n: number) => String(Math.abs(n)).padStart(2, '0');

	return (
		`${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}` +
		`T${pad(d.getHours())}:${pad(d.getMinutes())}:00` +
		formatUtcOffset(-d.getTimezoneOffset())
	);
}
