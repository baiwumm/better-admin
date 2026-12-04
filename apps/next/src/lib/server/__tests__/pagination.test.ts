import { describe, expect, it, vi } from "vitest";

import { normalizePaging } from "@/lib/server/pagination";

vi.mock("server-only", () => ({}));

describe("normalizePaging", () => {
  it("缺省 page=1、pageSize=10，withOrder 缺省 desc", () => {
    expect(normalizePaging({})).toEqual({ page: 1, pageSize: 10 });
    expect(normalizePaging({}, { withOrder: true })).toEqual({
      page: 1,
      pageSize: 10,
      order: "desc",
    });
  });

  it("拒绝非法 page 与 pageSize", () => {
    expect(() => normalizePaging({ page: 0 })).toThrow(
      expect.objectContaining({ status: 400, code: "VALIDATION_ERROR" }),
    );
    expect(() => normalizePaging({ page: 1.5 })).toThrow();
    expect(() => normalizePaging({ pageSize: 15 })).toThrow();
  });

  it("withOrder 只接受 asc/desc", () => {
    expect(normalizePaging({ order: "asc" }, { withOrder: true }).order).toBe(
      "asc",
    );
    expect(() =>
      normalizePaging({ order: "sideways" }, { withOrder: true }),
    ).toThrow(expect.objectContaining({ code: "VALIDATION_ERROR" }));
  });
});
