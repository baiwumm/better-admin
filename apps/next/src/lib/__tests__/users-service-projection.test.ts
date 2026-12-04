import { beforeEach, describe, expect, it, vi } from "vitest";

import { findUser, listUsers } from "@/lib/server/users-service";

const { selectMock } = vi.hoisted(() => ({ selectMock: vi.fn() }));

vi.mock("server-only", () => ({}));
vi.mock("@/db/client", () => ({
  db: { select: selectMock },
}));

const PUBLIC_COLUMNS = [
  "id",
  "username",
  "email",
  "displayName",
  "avatar",
  "phone",
  "tags",
  "lastLoginAt",
  "website",
  "githubUsername",
  "xUsername",
  "deptId",
  "employeeNo",
  "employmentStatus",
  "entryDate",
  "gender",
  "status",
  "createdAt",
  "updatedAt",
];

function queryReturning(result: unknown[]) {
  return {
    from: vi.fn().mockReturnThis(),
    innerJoin: vi.fn().mockReturnThis(),
    leftJoin: vi.fn().mockReturnThis(),
    where: vi.fn().mockReturnThis(),
    orderBy: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    offset: vi.fn().mockResolvedValue(result),
    then: (
      resolve: (value: unknown[]) => unknown,
      reject: (reason?: unknown) => unknown,
    ) => Promise.resolve(result).then(resolve, reject),
  };
}

function deferredQuery() {
  let resolve!: (value: unknown[]) => void;
  let started = false;
  const promise = new Promise<unknown[]>((done) => {
    resolve = done;
  });

  return {
    query: {
      from: vi.fn().mockReturnThis(),
      innerJoin: vi.fn().mockReturnThis(),
      leftJoin: vi.fn().mockReturnThis(),
      where: vi.fn().mockReturnThis(),
      orderBy: vi.fn().mockReturnThis(),
      then: (
        onFulfilled: (value: unknown[]) => unknown,
        onRejected: (reason?: unknown) => unknown,
      ) => {
        started = true;

        return promise.then(onFulfilled, onRejected);
      },
    },
    resolve,
    get started() {
      return started;
    },
  };
}

describe("用户查询显式列投影", () => {
  beforeEach(() => {
    selectMock.mockReset();
  });

  it("列表数据页只选择公开列", async () => {
    selectMock.mockImplementation((columns: object) =>
      queryReturning("count" in columns ? [{ count: 0 }] : []),
    );

    await listUsers({ page: 1, pageSize: 10 });

    const dataColumns = selectMock.mock.calls[1][0] as Record<string, unknown>;

    expect(Object.keys(dataColumns)).toEqual(PUBLIC_COLUMNS);
    expect(dataColumns).not.toHaveProperty("passwordHash");
    expect(dataColumns).not.toHaveProperty("tokenVersion");
    expect(dataColumns).not.toHaveProperty("deletedAt");
  });

  it("详情只选择公开列", async () => {
    selectMock.mockReturnValue(queryReturning([]));

    await expect(findUser("missing")).rejects.toMatchObject({
      status: 404,
      code: "USER_NOT_FOUND",
    });

    const detailColumns = selectMock.mock.calls[0][0] as Record<
      string,
      unknown
    >;

    expect(Object.keys(detailColumns)).toEqual(PUBLIC_COLUMNS);
  });

  it("列表三组回填并行发起且按原字段顺序合并", async () => {
    const row = {
      id: "u1",
      username: "alice",
      email: "alice@example.com",
      displayName: "Alice",
      avatar: null,
      phone: null,
      tags: [],
      lastLoginAt: null,
      website: null,
      githubUsername: null,
      xUsername: null,
      deptId: "d1",
      employeeNo: "E1",
      employmentStatus: "employed",
      entryDate: null,
      gender: null,
      status: "active",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
    };
    const dept = deferredQuery();
    const posts = deferredQuery();
    const roles = deferredQuery();

    selectMock
      .mockReturnValueOnce(queryReturning([{ count: 1 }]))
      .mockReturnValueOnce(queryReturning([row]))
      .mockReturnValueOnce(dept.query)
      .mockReturnValueOnce(posts.query)
      .mockReturnValueOnce(roles.query);

    const pending = listUsers({ page: 1, pageSize: 10 });

    await vi.waitFor(() => {
      expect(dept.started).toBe(true);
      expect(posts.started).toBe(true);
      expect(roles.started).toBe(true);
    });
    expect(selectMock).toHaveBeenCalledTimes(5);

    dept.resolve([{ id: "u1", deptName: "研发部" }]);
    posts.resolve([
      {
        userId: "u1",
        id: "p1",
        name: "前端组",
        category: "management",
        isMain: true,
      },
    ]);
    roles.resolve([
      { userId: "u1", id: "r1", name: "管理员", code: "admin", sort: 1 },
    ]);

    const result = await pending;

    expect(result.pagination).toEqual({ page: 1, pageSize: 10, total: 1 });
    expect(Object.keys(result.data[0])).toEqual([
      "id",
      "username",
      "email",
      "displayName",
      "avatar",
      "phone",
      "tags",
      "website",
      "githubUsername",
      "xUsername",
      "status",
      "createdAt",
      "updatedAt",
      "lastLoginAt",
      "deptId",
      "deptName",
      "employeeNo",
      "entryDate",
      "employmentStatus",
      "gender",
      "posts",
      "roles",
    ]);
    expect(result.data[0]).toMatchObject({
      id: "u1",
      deptName: "研发部",
      posts: [
        { id: "p1", name: "前端组", category: "management", isMain: true },
      ],
      roles: [{ id: "r1", name: "管理员", code: "admin" }],
    });
  });
});
