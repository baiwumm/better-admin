import { describe, expect, it } from "vitest";

import type { Contribution } from "../github-activity-types";
import {
  defaultFormatDay,
  gapFor,
  toMonthLabels,
  toWeeks,
  weeksFor,
} from "../github-activity-utils";

const day = (date: string, count = 0): Contribution => ({
  date,
  count,
  level: 0,
});

describe("github-activity-utils", () => {
  it("计算格子间距与周数下限", () => {
    expect(gapFor(1)).toBe(2);
    expect(gapFor(11)).toBe(3);
    expect(weeksFor(0)).toBe(1);
    expect(weeksFor(12)).toBe(53);
  });

  it("按 7 天切分周并保留末尾不足一周", () => {
    const contributions = Array.from({ length: 15 }, (_, index) =>
      day(`2026-01-${String(index + 1).padStart(2, "0")}`),
    );

    expect(toWeeks(contributions).map((week) => week.length)).toEqual([
      7, 7, 1,
    ]);
  });

  it("仅为连续至少三周的月份段生成标签", () => {
    const weeks = [
      [day("2026-01-04")],
      [day("2026-01-11")],
      [day("2026-01-18")],
      [day("2026-02-01")],
      [day("2026-02-08")],
      [day("2026-02-15")],
    ];

    expect(toMonthLabels(weeks)).toEqual([
      "Jan",
      null,
      null,
      "Feb",
      null,
      null,
    ]);
  });

  it("默认日期文案复用模块级 formatter", () => {
    expect(defaultFormatDay(day("2026-01-02", 1))).toBe(
      "1 contribution on Jan 2, 2026",
    );
    expect(defaultFormatDay(day("2026-01-02", 2))).toBe(
      "2 contributions on Jan 2, 2026",
    );
  });
});
