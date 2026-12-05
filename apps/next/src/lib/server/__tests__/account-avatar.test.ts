import { beforeEach, describe, expect, it, vi } from "vitest";

const { findFirstMock, updateMock, insertMock, uploadMock, removeMock } =
  vi.hoisted(() => ({
    findFirstMock: vi.fn(),
    updateMock: vi.fn(),
    insertMock: vi.fn(),
    uploadMock: vi.fn(),
    removeMock: vi.fn(),
  }));

vi.mock("server-only", () => ({}));
vi.mock("@/db/client", () => ({
  db: {
    query: { users: { findFirst: findFirstMock } },
    update: updateMock,
    insert: insertMock,
  },
}));
vi.mock("@/lib/server/avatar-storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/server/avatar-storage")>()),
  uploadAvatar: uploadMock,
  removeAvatarObject: removeMock,
}));

import { updateAccountAvatar } from "../account-service";

const file = {
  buffer: Buffer.from("avatar"),
  mimetype: "image/webp",
  size: 6,
};

function mockDatabase(avatar: string | null): void {
  findFirstMock.mockResolvedValue({ id: "user-1", avatar });
  updateMock.mockReturnValue({
    set: vi.fn().mockReturnThis(),
    where: vi.fn().mockResolvedValue(undefined),
  });
  insertMock.mockReturnValue({
    values: vi.fn().mockResolvedValue(undefined),
  });
}

describe("updateAccountAvatar Storage cleanup", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("扩展名变化时删除旧对象", async () => {
    mockDatabase(
      "https://example.supabase.co/storage/v1/object/public/avatars/user-1.png?v=1",
    );
    uploadMock.mockResolvedValue(
      "https://example.supabase.co/storage/v1/object/public/avatars/user-1.webp?v=2",
    );

    await updateAccountAvatar("user-1", file);

    expect(removeMock).toHaveBeenCalledWith("user-1.png");
  });

  it("同扩展名覆盖时不删除新对象", async () => {
    mockDatabase(
      "https://example.supabase.co/storage/v1/object/public/avatars/user-1.webp?v=1",
    );
    uploadMock.mockResolvedValue(
      "https://example.supabase.co/storage/v1/object/public/avatars/user-1.webp?v=2",
    );

    await updateAccountAvatar("user-1", file);

    expect(removeMock).not.toHaveBeenCalled();
  });

  it("没有旧头像时不删除对象", async () => {
    mockDatabase(null);
    uploadMock.mockResolvedValue(
      "https://example.supabase.co/storage/v1/object/public/avatars/user-1.webp?v=2",
    );

    await updateAccountAvatar("user-1", file);

    expect(removeMock).not.toHaveBeenCalled();
  });
});
