import { useEffect } from "react";
import type { Settings } from "../types";
import { FONT_PAIRS } from "../types";
import { computeAutoContrastTheme } from "./autoContrast";
import { CUSTOM_FONT_FAMILY } from "./fonts";

/**
 * Applies the complete LifeLog Stitch Obsidian Matte / Warm Alabaster theme,
 * WCAG Auto-Contrast CSS variables, typography, density, and accessibility attributes.
 */
export function useApplyTheme(s: Settings) {
  useEffect(() => {
    if (!s) return;
    const mode = s.themeMode === "dark" ? "dark" : "light";
    const comfort = s.highContrast
      ? "high"
      : s.eyeComfort ?? "standard";

    const palette = computeAutoContrastTheme(
      mode,
      comfort,
      s.accent || "#FF4D3D"
    );

    const root = document.documentElement;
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
    root.style.setProperty("--ring", `color-mix(in srgb, ${palette.accent} 32%, transparent)`);
    root.style.setProperty("--accent-soft", `color-mix(in srgb, ${palette.accent} 14%, transparent)`);
    root.style.setProperty("--uizoom", String(Math.max(1, Math.min(2, (s.uiZoom || 100) / 100))));

    const fontDef = FONT_PAIRS[s.fontPair];
    const fam = s.customFontName
      ? `'${CUSTOM_FONT_FAMILY}', sans-serif`
      : fontDef?.family ?? "'Inter', system-ui, sans-serif";
    root.style.setProperty("--font-body", fam);
    root.style.setProperty("--font-display", fam);
    document.body.style.fontFamily = fam;

    root.dataset.theme = mode;
    root.dataset.comfort = comfort;
    root.dataset.density = s.compactDensity ? "compact" : "comfortable";
    root.dataset.engine = s.layout ?? "glass";
    root.dataset.mobileEngine = s.mobileLayout ?? "classic";
    root.style.background = palette.bg;
    root.style.color = palette.text;
    document.body.style.background = palette.bg;
    document.body.style.color = palette.text;
    root.dataset.reduceMotion = String(!!s.reduceMotion);
    root.dataset.reduceTransparency = String(!!s.reduceTransparency);
    root.dataset.highContrast = String(comfort === "high");
  }, [s]);
}
