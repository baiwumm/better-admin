import type { Contribution } from "./github-activity-types";

const WEEKS_PER_MONTH = 365.25 / 12 / 7;
const MIN_LABEL_WEEKS = 3;
const MONTH_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const DEFAULT_DATE_FORMAT = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
});

export const gapFor = (cellSize: number) =>
  Math.max(2, Math.round(cellSize / 4));

/** 永不为零：weeks.slice(-0) 会返回全部历史而非空。 */
export const weeksFor = (months: number) =>
  Math.max(1, Math.ceil(months * WEEKS_PER_MONTH));

export function toWeeks(contributions: Contribution[]): Contribution[][] {
  const weeks: Contribution[][] = [];

  for (let i = 0; i < contributions.length; i += 7) {
    weeks.push(contributions.slice(i, i + 7));
  }

  return weeks;
}

export function toMonthLabels(weeks: Contribution[][]): (string | null)[] {
  const labels: (string | null)[] = weeks.map(() => null);
  const monthAt = (index: number) => weeks[index]?.[0]?.date.slice(5, 7);

  let start = 0;

  for (let i = 1; i <= weeks.length; i++) {
    if (i < weeks.length && monthAt(i) === monthAt(start)) continue;
    // 太短的月份段比标签本身还窄，会压到下个月
    if (i - start >= MIN_LABEL_WEEKS) {
      labels[start] = MONTH_NAMES[Number(monthAt(start)) - 1] ?? null;
    }
    start = i;
  }

  return labels;
}

export function defaultFormatDay(day: Contribution): string {
  const noun = day.count === 1 ? "contribution" : "contributions";
  const date = DEFAULT_DATE_FORMAT.format(new Date(`${day.date}T00:00:00`));

  return `${day.count} ${noun} on ${date}`;
}
