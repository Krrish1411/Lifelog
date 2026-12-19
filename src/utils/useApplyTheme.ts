import { useEffect } from "react";
import type { Settings, SofthourTheme, UiEngine } from "../types";
import { FONT_PAIRS } from "../types";
import { CUSTOM_FONT_FAMILY } from "./fonts";

export const LIGHT_THEME_PRESETS: ReadonlySet<SofthourTheme> = new Set([
  "mocha",
  "sage",
  "blush",
]);

export const SOFTHOUR_LIGHT_THEMES = LIGHT_THEME_PRESETS;

export function isLightThemePreset(theme: SofthourTheme): boolean {
  return LIGHT_THEME_PRESETS.has(theme);
}

export const isSofthourLightTheme = isLightThemePreset;

const VALID_ENGINES: ReadonlySet<UiEngine> = new Set(["bento", "swiss", "glass"]);

export function resolveUiEngine(engine?: UiEngine): UiEngine {
  return engine && VALID_ENGINES.has(engine) ? engine : "bento";
}

/**
 * Applies LifeLog OS 3-Engine + 5-Theme atmospheric tokens via dataset attributes
 * (`data-theme-preset`, `data-theme`, `data-engine`, `data-ambient-scene`,
 * `data-reduce-motion`, `data-high-contrast`, `--uizoom`, `--font-display`).
 */
export function useApplyTheme(s: Settings) {
  useEffect(() => {
    if (!s) return;
    const root = document.documentElement;
    const preset: SofthourTheme =
      s.softhourTheme &&
      ["midnight", "plum", "mocha", "sage", "blush"].includes(s.softhourTheme)
        ? s.softhourTheme
        : s.themeMode === "light"
        ? "mocha"
        : "midnight";
    const mode = isLightThemePreset(preset) ? "light" : "dark";
    const engine = resolveUiEngine(s.uiEngine);
    const comfort = s.highContrast ? "high" : s.eyeComfort ?? "standard";

    root.classList.add("ll-theme-switching");

    root.dataset.themePreset = preset;
    root.dataset.theme = mode;
    root.dataset.engine = engine;
    root.dataset.ambientScene = s.ambientScene ?? "auto";
    root.dataset.comfort = comfort;
    root.dataset.density = s.compactDensity ? "compact" : "comfortable";
    root.dataset.reduceMotion = String(!!s.reduceMotion);
    root.dataset.highContrast = String(comfort === "high");

    // Clean legacy dual-mode attributes if lingering from pre-v2 sessions
    delete root.dataset.uiMode;
    delete root.dataset.softhourTheme;
    delete root.dataset.mobileEngine;

    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        root.classList.remove("ll-theme-switching");
      });
    });

    root.style.setProperty(
      "--uizoom",
      String(Math.max(0.9, Math.min(1.4, (s.uiZoom || 100) / 100)))
    );

    const fontDef = FONT_PAIRS[s.fontPair];
    const bodyFam = s.customFontName
      ? `'${CUSTOM_FONT_FAMILY}', sans-serif`
      : fontDef?.family ?? "'Inter', system-ui, sans-serif";

    const displayFam =
      engine === "swiss"
        ? '"Instrument Serif", ui-serif, Georgia, serif'
        : engine === "bento"
        ? '"Space Grotesk", "Inter", system-ui, sans-serif'
        : '"Inter", -apple-system, BlinkMacSystemFont, system-ui, sans-serif';

    root.style.setProperty("--font-body", bodyFam);
    root.style.setProperty("--font-display", displayFam);
    root.style.setProperty(
      "--font-serif",
      '"Instrument Serif", ui-serif, Georgia, serif'
    );
    document.body.style.fontFamily = bodyFam;

    return () => {
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
    };
  }, [s]);
}
