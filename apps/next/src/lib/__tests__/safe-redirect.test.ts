import { describe, expect, it } from "vitest";

import { isSafeInternalPath } from "@/lib/safe-redirect";

describe("isSafeInternalPath", () => {
  it.each([
    ["/", true],
    ["/settings/users", true],
    ["/settings/users?page=2", true],
    ["/org/notices/n-1#read", true],
    ["//evil.com", false],
    ["/\\evil.com", false],
    ["https://evil.com", false],
    ["javascript:alert(1)", false],
    ["///evil.com", false],
    ["/settings\u0000/users", false],
    ["/settings\n/users", false],
    ["", false],
    [undefined, false],
    [null, false],
    ["settings/users", false],
  ])("%j → %s", (value, expected) => {
    expect(isSafeInternalPath(value)).toBe(expected);
  });
});
