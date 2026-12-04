import { describe, expect, it } from "vitest";

import { getMenuErrorMessage } from "../menu-api";

import { ApiClientError } from "@/lib/api-client";

describe("getMenuErrorMessage", () => {
  it("已知菜单错误码返回本地化文案", () => {
    expect(
      getMenuErrorMessage(
        new ApiClientError(409, "MENU_HAS_CHILDREN", "后端原文"),
      ),
    ).toBe("该菜单存在子菜单，无法删除");
    expect(
      getMenuErrorMessage(
        new ApiClientError(409, "MENU_TO_EXISTS", "后端原文"),
      ),
    ).toBe("路由路径已存在");
  });

  it("未知错误码回退后端 message", () => {
    expect(
      getMenuErrorMessage(new ApiClientError(500, "UNKNOWN", "服务暂时不可用")),
    ).toBe("服务暂时不可用");
  });

  it("非 ApiClientError 回退为错误字符串", () => {
    expect(getMenuErrorMessage(new Error("网络失败"))).toBe("网络失败");
    expect(getMenuErrorMessage("unknown")).toBe("unknown");
  });
});
