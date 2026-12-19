import { beforeEach, describe, expect, it } from "vitest";

import { queryClient } from "@/lib/query-client";
import { useAuthStore } from "@/stores/auth-store";
import { useTabsStore } from "@/stores/tabs-store";

describe("auth-store clearSession", () => {
  beforeEach(() => {
    queryClient.clear();
    useAuthStore.setState({
      user: null,
      rememberMe: false,
      isAuthenticated: false,
      isLoading: false,
    });
    useTabsStore.setState({
      paths: ["/", "/settings/users"],
      meta: { "/settings/users": { title: "用户管理" } },
      refreshSeq: { "/settings/users": 1 },
    });
  });

  it("同时清空认证态、查询缓存与标签页，避免换账号串号", () => {
    queryClient.setQueryData(["menus", "tree"], [{ id: "m-1" }]);
    queryClient.setQueryData(["notices", "list"], [{ id: "n-1" }]);
    useAuthStore.setState({
      user: { id: "u-1", username: "alice" } as never,
      rememberMe: true,
      isAuthenticated: true,
    });

    useAuthStore.getState().clearSession();

    expect(useAuthStore.getState()).toMatchObject({
      user: null,
      rememberMe: false,
      isAuthenticated: false,
    });
    expect(queryClient.getQueryCache().getAll()).toHaveLength(0);
    expect(useTabsStore.getState().paths).toEqual([]);
    expect(useTabsStore.getState().meta).toEqual({});
    expect(useTabsStore.getState().refreshSeq).toEqual({});
  });
});
