import { useEffect } from "react";
import type { Settings, SofthourTheme } from "../types";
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

/**
 * Applies LifeLog v2.0.0 unified atmospheric theme tokens via dataset attributes
 * (`data-theme-preset`, `data-theme`, `data-ambient-scene`, `data-reduce-motion`,
 * `data-high-contrast`, `--uizoom`) with zero dual-mode clashes.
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
    const comfort = s.highContrast ? "high" : s.eyeComfort ?? "standard";

    root.dataset.themePreset = preset;
    root.dataset.theme = mode;
    root.dataset.ambientScene = s.ambientScene ?? "auto";
    root.dataset.comfort = comfort;
    root.dataset.density = s.compactDensity ? "compact" : "comfortable";
    root.dataset.reduceMotion = String(!!s.reduceMotion);
    root.dataset.highContrast = String(comfort === "high");

    // Clean legacy dual-mode attributes if lingering from pre-v2 sessions
    delete root.dataset.uiMode;
    delete root.dataset.softhourTheme;
    delete root.dataset.engine;
    delete root.dataset.mobileEngine;

    root.style.setProperty(
      "--uizoom",
      String(Math.max(0.9, Math.min(1.4, (s.uiZoom || 100) / 100)))
    );

    const fontDef = FONT_PAIRS[s.fontPair];
    const fam = s.customFontName
      ? `'${CUSTOM_FONT_FAMILY}', sans-serif`
      : fontDef?.family ?? "'Inter', system-ui, sans-serif";
    root.style.setProperty("--font-body", fam);
    root.style.setProperty("--font-display", fam);
    root.style.setProperty(
      "--font-serif",
      '"Instrument Serif", ui-serif, Georgia, serif'
    );
    document.body.style.fontFamily = fam;
  }, [s]);
}
