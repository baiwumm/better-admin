import { afterEach, describe, expect, it, vi } from "vitest";

import {
  applyThemeModeInstant,
  initDesignTheme,
  useDesignThemeStore,
} from "../design-theme-store";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("design theme store 存储降级", () => {
  it("localStorage 读写被禁时初始化与主题操作均不抛错", () => {
    const getItem = vi.fn(() => {
      throw new Error("storage disabled");
    });
    const setItem = vi.fn(() => {
      throw new Error("storage disabled");
    });
    const root = {
      classList: {
        add: vi.fn(),
        remove: vi.fn(),
        contains: vi.fn().mockReturnValue(false),
      },
      setAttribute: vi.fn(),
      removeAttribute: vi.fn(),
    };

    vi.stubGlobal("window", { localStorage: { getItem, setItem } });
    vi.stubGlobal("document", { documentElement: root });

    expect(() => initDesignTheme()).not.toThrow();
    expect(getItem).toHaveBeenCalledTimes(8);
    expect(useDesignThemeStore.getState()).toMatchObject({
      colorVision: "normal",
      designThemeId: "default",
      radius: "medium",
      transitionDirection: "ltr",
      routeTransition: "glide",
      routeTransitionSpeed: "normal",
      showTabs: true,
      themeMode: "system",
    });

    expect(() => {
      const state = useDesignThemeStore.getState();

      state.setColorVision("grayscale");
      state.setDesignTheme("default");
      state.setRadius("large");
      state.setTransitionDirection("rtl");
      state.setRouteTransition("none");
      state.setRouteTransitionSpeed("fast");
      state.setShowTabs(false);
      applyThemeModeInstant("dark");
    }).not.toThrow();
    expect(setItem).toHaveBeenCalledTimes(8);
  });
});
