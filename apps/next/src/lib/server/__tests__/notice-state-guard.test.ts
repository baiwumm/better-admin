import type { AuthUser } from "@/lib/api-types";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { remindNotice, withdrawNotice } from "@/lib/server/notices-service";

const mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  transaction: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/db/client", () => ({
  db: {
    query: { notices: { findFirst: mocks.findFirst } },
    transaction: mocks.transaction,
  },
}));

const user: AuthUser = {
  id: "user-1",
  username: "admin",
  displayName: "Admin",
  email: "admin@example.test",
  avatar: null,
  phone: null,
  tags: [],
  website: null,
  githubUsername: null,
  xUsername: null,
  roles: ["super_admin"],
  permissions: "9223372036854775807",
};

describe("notice state guards", () => {
  beforeEach(() => {
    mocks.findFirst.mockReset();
    mocks.transaction.mockReset();
  });

  it.each(["draft", "withdrawn"])("%s 公告不可催办", async (status) => {
    mocks.findFirst.mockResolvedValue({
      id: "notice-1",
      publisherId: user.id,
      status,
    });

    await expect(remindNotice("notice-1", user)).rejects.toMatchObject({
      status: 409,
      code: "NOTICE_NOT_PUBLISHED",
    });
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it("非 published 公告不可撤回", async () => {
    mocks.findFirst.mockResolvedValue({
      id: "notice-1",
      publisherId: user.id,
      status: "draft",
    });

    await expect(withdrawNotice("notice-1", user)).rejects.toMatchObject({
      status: 409,
      code: "NOTICE_NOT_PUBLISHED",
    });
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
});
