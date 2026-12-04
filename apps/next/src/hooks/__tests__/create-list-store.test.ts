import { describe, expect, it } from "vitest";

import { createListStore } from "@/hooks/create-list-store";

describe("createListStore", () => {
  it("初始状态为 page=1 / pageSize=10 / 空搜索 / 空排序 / 默认筛选", () => {
    const useStore = createListStore<{
      status: string | null;
      roleId: string | null;
    }>({
      status: null,
      roleId: null,
    });
    const state = useStore.getState();

    expect(state.page).toBe(1);
    expect(state.pageSize).toBe(10);
    expect(state.search).toBe("");
    expect(state.sorting).toEqual([]);
    expect(state.filters).toEqual({ status: null, roleId: null });
    expect(state.epoch).toBe(0);
  });

  it("setPage 直接生效，setPageSize 重置回第 1 页", () => {
    const useStore = createListStore({});

    useStore.getState().setPage(3);
    expect(useStore.getState().page).toBe(3);

    useStore.getState().setPageSize(20);
    expect(useStore.getState().pageSize).toBe(20);
    expect(useStore.getState().page).toBe(1);
  });

  it("setSearch / setFilters / reset 使 epoch 递增", () => {
    const useStore = createListStore<{ status: string | null }>({
      status: null,
    });

    useStore.getState().setSearch("admin");
    expect(useStore.getState().epoch).toBe(1);

    useStore.getState().setFilters({ status: "active" });
    expect(useStore.getState().epoch).toBe(2);

    useStore.getState().reset();
    expect(useStore.getState().epoch).toBe(3);
  });

  it("setPage / setPageSize / setSorting 不影响 epoch", () => {
    const useStore = createListStore({ status: null });

    useStore.getState().setSearch("admin");
    const { epoch } = useStore.getState();

    useStore.getState().setPage(3);
    useStore.getState().setPageSize(20);
    useStore.getState().setSorting([{ desc: true, id: "createdAt" }]);

    expect(useStore.getState().epoch).toBe(epoch);
  });

  it("同值 setFilters 不重置页码、不 bump epoch（M-16）", () => {
    const useStore = createListStore<{ deptId: string | null }>({
      deptId: null,
    });

    useStore.getState().setFilters({ deptId: "dept-1" });
    useStore.getState().setPage(4);
    const before = useStore.getState();

    useStore.getState().setFilters({ deptId: "dept-1" });
    const after = useStore.getState();

    expect(after.page).toBe(4);
    expect(after.epoch).toBe(before.epoch);
    expect(after.filters).toBe(before.filters);
  });

  it("setFilters 局部合并且不覆盖其它筛选字段", () => {
    const useStore = createListStore<{
      status: string | null;
      roleId: string | null;
    }>({
      status: null,
      roleId: "r1",
    });

    useStore.getState().setFilters({ status: "disabled" });

    expect(useStore.getState().filters).toEqual({
      status: "disabled",
      roleId: "r1",
    });
    expect(useStore.getState().page).toBe(1);
  });

  it("reset 全量回到初始态且默认筛选不被污染", () => {
    const useStore = createListStore<{
      status: string | null;
      roleId: string | null;
    }>({
      status: null,
      roleId: null,
    });

    useStore.getState().setFilters({ status: "active", roleId: "r2" });
    useStore.getState().setPage(9);
    useStore.getState().setSearch("x");
    useStore.getState().reset();

    expect(useStore.getState()).toMatchObject({
      page: 1,
      pageSize: 10,
      search: "",
      filters: { status: null, roleId: null },
    });

    useStore.getState().setFilters({ status: "disabled" });
    expect(useStore.getState().filters).toEqual({
      status: "disabled",
      roleId: null,
    });
  });
});
