import { useEffect } from "react";
import type { Settings, SofthourTheme } from "../types";
import { FONT_PAIRS } from "../types";
import { computeAutoContrastTheme } from "./autoContrast";
import { CUSTOM_FONT_FAMILY } from "./fonts";

export const SOFTHOUR_LIGHT_THEMES: ReadonlySet<SofthourTheme> = new Set([
  "mocha",
  "sage",
  "blush",
]);

export function isSofthourLightTheme(theme: SofthourTheme): boolean {
  return SOFTHOUR_LIGHT_THEMES.has(theme);
}

const CLASSIC_VAR_KEYS = [
  "--bg",
  "--sidebar",
  "--panel",
  "--panel2",
  "--line",
  "--text",
  "--mut",
  "--ok",
  "--warn",
  "--danger",
  "--accent",
  "--on-accent",
  "--ring",
  "--accent-soft",
] as const;

/**
 * Applies either the Softhour Studio dual-mode dataset attributes (letting
 * `src/styles/softhour.css` take full precedence) OR the exact Classic LifeLog
 * Stitch Obsidian Matte / Warm Alabaster auto-contrast inline CSS tokens.
 */
export function useApplyTheme(s: Settings) {
  useEffect(() => {
    if (!s) return;
    const root = document.documentElement;
    const uiMode = s.uiMode === "classic" ? "classic" : "softhour";
    const sfTheme: SofthourTheme =
      s.softhourTheme ?? (s.themeMode === "light" ? "mocha" : "midnight");
    const mode =
      uiMode === "softhour"
        ? isSofthourLightTheme(sfTheme)
          ? "light"
          : "dark"
        : s.themeMode === "dark"
        ? "dark"
        : "light";
    const comfort = s.highContrast ? "high" : s.eyeComfort ?? "standard";

    root.dataset.uiMode = uiMode;
    root.dataset.theme = mode;
    root.dataset.comfort = comfort;
    root.dataset.density = s.compactDensity ? "compact" : "comfortable";
    root.dataset.engine = s.layout || "planify";
    root.dataset.mobileEngine = s.mobileLayout || "classic";
    root.dataset.reduceMotion = String(!!s.reduceMotion);
    root.dataset.reduceTransparency = String(!!s.reduceTransparency);
    root.dataset.highContrast = String(comfort === "high");

    root.style.setProperty(
      "--uizoom",
      String(Math.max(0.9, Math.min(2, (s.uiZoom || 100) / 100)))
    );

    const fontDef = FONT_PAIRS[s.fontPair];
    const fam = s.customFontName
      ? `'${CUSTOM_FONT_FAMILY}', sans-serif`
      : fontDef?.family ?? "'Inter', system-ui, sans-serif";
    root.style.setProperty("--font-body", fam);
    root.style.setProperty("--font-display", fam);
    document.body.style.fontFamily = fam;

    if (uiMode === "softhour") {
      root.dataset.softhourTheme = sfTheme;
      root.dataset.ambientScene = s.ambientScene ?? "auto";
      root.style.setProperty(
        "--font-serif",
        '"Instrument Serif", ui-serif, Georgia, serif'
      );
      for (const k of CLASSIC_VAR_KEYS) {
        root.style.removeProperty(k);
      }
      root.style.removeProperty("background");
      root.style.removeProperty("color");
      document.body.style.removeProperty("background");
      document.body.style.removeProperty("color");
      return;
    }

    // Classic LifeLog mode: 1-click rollback restores exact Stitch palette
    delete root.dataset.softhourTheme;
    delete root.dataset.ambientScene;
    root.style.removeProperty("--font-serif");

    const palette = computeAutoContrastTheme(
      mode,
      comfort,
      s.accent || "#FF4D3D"
    );

    root.style.setProperty("--bg", palette.bg);
    root.style.setProperty("--sidebar", palette.sidebar);
    root.style.setProperty("--panel", palette.panel);
    root.style.setProperty("--panel2", palette.panel2);
    root.style.setProperty("--line", palette.line);
    root.style.setProperty("--text", palette.text);
    root.style.setProperty("--mut", palette.mut);
    root.style.setProperty("--ok", palette.ok);
    root.style.setProperty("--warn", palette.warn);
    root.style.setProperty("--danger", palette.danger);
    root.style.setProperty("--accent", palette.accent);
    root.style.setProperty("--on-accent", palette.onAccent);
    root.style.setProperty(
      "--ring",
      `color-mix(in srgb, ${palette.accent} 32%, transparent)`
    );
    root.style.setProperty(
      "--accent-soft",
      `color-mix(in srgb, ${palette.accent} 14%, transparent)`
    );
    root.style.background = palette.bg;
    root.style.color = palette.text;
    document.body.style.background = palette.bg;
    document.body.style.color = palette.text;
  }, [s]);
}
