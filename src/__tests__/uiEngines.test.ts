import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_SETTINGS, type UiEngine } from "../types";
import { isLightThemePreset, resolveUiEngine } from "../utils/useApplyTheme";
import { runViewTransition } from "../utils/viewTransition";

describe("3-Engine UI architecture helpers", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("defaults settings.uiEngine to bento and resolves invalid values safely", () => {
    expect(DEFAULT_SETTINGS.uiEngine).toBe("bento");
    expect(resolveUiEngine(undefined)).toBe("bento");
    expect(resolveUiEngine("invalid" as UiEngine)).toBe("bento");
    expect(resolveUiEngine("bento")).toBe("bento");
    expect(resolveUiEngine("swiss")).toBe("swiss");
    expect(resolveUiEngine("glass")).toBe("glass");
    expect(resolveUiEngine("neopop" as UiEngine)).toBe("bento");
  });

  it("classifies the 5 WCAG AAA atmospheric presets correctly", () => {
    expect(isLightThemePreset("midnight")).toBe(false);
    expect(isLightThemePreset("plum")).toBe(false);
    expect(isLightThemePreset("mocha")).toBe(true);
    expect(isLightThemePreset("sage")).toBe(true);
    expect(isLightThemePreset("blush")).toBe(true);
  });

  it("executes runViewTransition immediately when reduceMotion is true or API is absent", () => {
    let called = 0;
    runViewTransition(() => {
      called += 1;
    }, true);
    expect(called).toBe(1);

    vi.stubGlobal("window", {
      matchMedia: () => ({ matches: false }),
    });
    vi.stubGlobal("document", {});
    runViewTransition(() => {
      called += 1;
    }, false);
    expect(called).toBe(2);
  });

  it("delegates to document.startViewTransition when supported and falls back on error", () => {
    let called = 0;
    const startViewTransition = vi.fn((cb: () => void) => {
      cb();
      return { finished: Promise.resolve() };
    });

    vi.stubGlobal("window", {
      matchMedia: () => ({ matches: false }),
    });
    vi.stubGlobal("document", { startViewTransition });

    runViewTransition(() => {
      called += 1;
    }, false);
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(called).toBe(1);

    vi.stubGlobal("document", {
      startViewTransition: () => {
        throw new Error("Transition unsupported");
      },
    });
    runViewTransition(() => {
      called += 1;
    }, false);
    expect(called).toBe(2);
  });
});
