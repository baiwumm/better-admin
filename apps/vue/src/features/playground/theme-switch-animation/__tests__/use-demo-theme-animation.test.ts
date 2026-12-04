import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";

import {
  type AnimationParams,
  useDemoThemeAnimation,
} from "../use-demo-theme-animation";

const { toggleThemeMock, applyThemeModeInstantMock } = vi.hoisted(() => ({
  toggleThemeMock: vi.fn(),
  applyThemeModeInstantMock: vi.fn(),
}));

vi.mock("theme-switch-animation/vue", () => ({
  useThemeAnimation: () => ({
    triggerRef: { value: null },
    toggleTheme: toggleThemeMock,
  }),
}));

vi.mock("@/stores/design-theme-store", () => ({
  useDesignThemeStore: () => ({
    isDark: false,
    applyThemeModeInstant: applyThemeModeInstantMock,
  }),
}));

const params = {
  animationType: "circle",
  duration: 1000,
  easing: "ease",
  blurAmount: 0,
  direction: "ltr",
  slatWidth: 72,
  waveWidth: 20,
  bladeCount: 6,
  reverse: "off",
} as AnimationParams;

describe("useDemoThemeAnimation", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.documentElement.removeAttribute("data-theme-demo-vt");
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
    document.documentElement.removeAttribute("data-theme-demo-vt");
  });

  it("触发动画后卸载组件立即摘除临时属性", async () => {
    const TestComponent = defineComponent({
      setup() {
        const { toggle } = useDemoThemeAnimation(() => params);

        return () => h("button", { onClick: toggle }, "trigger");
      },
    });
    const wrapper = mount(TestComponent);

    await wrapper.get("button").trigger("click");

    expect(document.documentElement.hasAttribute("data-theme-demo-vt")).toBe(
      true,
    );
    expect(toggleThemeMock).toHaveBeenCalledOnce();

    wrapper.unmount();

    expect(document.documentElement.hasAttribute("data-theme-demo-vt")).toBe(
      false,
    );
  });
});
