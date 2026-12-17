export type ComfortLevel = "standard" | "soft" | "high";
export type ContrastMode = "dark" | "light";

export interface AutoContrastPalette {
  mode: ContrastMode;
  comfort: ComfortLevel;
  bg: string;
  sidebar: string;
  panel: string;
  panel2: string;
  line: string;
  text: string;
  mut: string;
  accent: string;
  onAccent: string;
  ok: string;
  warn: string;
  danger: string;
}

export interface ContrastReport {
  textRatio: number;
  mutedRatio: number;
  accentRatio: number;
  accentButtonRatio: number;
  grade: "AAA" | "AA";
}

export const STITCH_ACCENTS = [
  { name: "Ember", hex: "#FF4D3D" },
  { name: "Emerald", hex: "#10B981" },
  { name: "Cobalt", hex: "#3B82F6" },
  { name: "Amber", hex: "#F59E0B" },
  { name: "Slate", hex: "#64748B" },
] as const;

export function parseHex(raw: string | null | undefined): [number, number, number] | null {
  if (!raw || typeof raw !== "string") return null;
  let hex = raw.trim().replace(/^#/, "");
  if (hex.length === 3) {
    hex = hex
      .split("")
      .map((c) => c + c)
      .join("");
  }
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return null;
  return [
    parseInt(hex.slice(0, 2), 16),
    parseInt(hex.slice(2, 4), 16),
    parseInt(hex.slice(4, 6), 16),
  ];
}

export function toHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    "#" +
    [clamp(r), clamp(g), clamp(b)]
      .map((v) => v.toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

export function relativeLuminance(hex: string): number {
  const rgb = parseHex(hex);
  if (!rgb) return 0;
  const [r, g, b] = rgb.map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

export function mixHex(aHex: string, bHex: string, t: number): string {
  const a = parseHex(aHex) ?? [0, 0, 0];
  const b = parseHex(bHex) ?? [255, 255, 255];
  return toHex(
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t
  );
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  switch (max) {
    case rn:
      h = (gn - bn) / d + (gn < bn ? 6 : 0);
      break;
    case gn:
      h = (bn - rn) / d + 2;
      break;
    default:
      h = (rn - gn) / d + 4;
      break;
  }
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const hue2rgb = (p: number, q: number, t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

export function softenAccentHex(hex: string, saturationDrop = 0.16): string {
  const rgb = parseHex(hex);
  if (!rgb) return "#FF4D3D";
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  const nextS = Math.max(0.08, s * (1 - saturationDrop));
  const nextL = l > 0.72 ? 0.66 : l < 0.25 ? 0.34 : l;
  const [r, g, b] = hslToRgb(h, nextS, nextL);
  return toHex(r, g, b);
}

/**
 * Nudges `fgHex` toward dark or light ink until contrast against BOTH bgA and bgB meets `minRatio`.
 */
export function ensureWcagContrast(
  fgHex: string,
  bgHex: string,
  minRatio: number,
  bgAltHex?: string
): string {
  const normalized = parseHex(fgHex) ? toHex(...parseHex(fgHex)!) : "#FFFFFF";
  const meets = (candidate: string) =>
    contrastRatio(candidate, bgHex) >= minRatio &&
    (!bgAltHex || contrastRatio(candidate, bgAltHex) >= minRatio);

  if (meets(normalized)) return normalized;

  const bgLum = relativeLuminance(bgHex);
  const towardWhite = bgLum < 0.35;
  const target = towardWhite ? "#FFFFFF" : "#090A0E";

  for (let i = 1; i <= 40; i++) {
    const step = mixHex(normalized, target, i / 40);
    if (meets(step)) return step;
  }

  // Fallback opposite polarity if needed
  const altTarget = towardWhite ? "#090A0E" : "#FFFFFF";
  return contrastRatio(target, bgHex) >= contrastRatio(altTarget, bgHex) ? target : altTarget;
}

export function bestAccentInk(accentHex: string): "#090A0E" | "#FFFFFF" {
  const darkInk = "#090A0E";
  const lightInk = "#FFFFFF";
  return contrastRatio(lightInk, accentHex) >= contrastRatio(darkInk, accentHex)
    ? lightInk
    : darkInk;
}

function stabilizeButtonAccent(accentHex: string, bgHex: string, panelHex: string, minOnBg: number): string {
  let candidate = ensureWcagContrast(accentHex, bgHex, minOnBg, panelHex);
  const ink = bestAccentInk(candidate);
  if (contrastRatio(ink, candidate) >= 4.5) {
    return candidate;
  }
  // Nudge candidate subtly so button ink contrast reaches >= 4.5:1 while keeping readability on bg/panel
  const stepTarget = ink === "#FFFFFF" ? "#090A0E" : "#FFFFFF";
  for (let i = 1; i <= 24; i++) {
    const nudged = mixHex(candidate, stepTarget, i / 48);
    const nudgedInk = bestAccentInk(nudged);
    if (
      contrastRatio(nudgedInk, nudged) >= 4.5 &&
      contrastRatio(nudged, bgHex) >= minOnBg &&
      contrastRatio(nudged, panelHex) >= minOnBg
    ) {
      return nudged;
    }
  }
  return candidate;
}

export function computeAutoContrastTheme(
  mode: ContrastMode,
  comfort: ComfortLevel = "standard",
  accentHex = "#FF4D3D"
): AutoContrastPalette {
  const dark = mode === "dark";

  const surfaces = dark
    ? comfort === "soft"
      ? {
          bg: "#11141B",
          sidebar: "#151923",
          panel: "#181C27",
          panel2: "#1F2432",
          line: "#2B3244",
        }
      : {
          bg: "#090A0E",
          sidebar: "#0D0F15",
          panel: "#11131A",
          panel2: "#171A23",
          line: comfort === "high" ? "#3A4054" : "#232734",
        }
    : comfort === "soft"
    ? {
        bg: "#F1EFE9",
        sidebar: "#EAE7DF",
        panel: "#F8F7F4",
        panel2: "#E5E2D9",
        line: "#D5D0C3",
      }
    : {
        bg: "#F7F6F3",
        sidebar: "#F1EFE9",
        panel: "#FFFFFF",
        panel2: "#EDEBE4",
        line: comfort === "high" ? "#B8B4A8" : "#DFDCD2",
      };

  const textMin = comfort === "high" ? 10 : 7;
  const mutMin = comfort === "high" ? 5.8 : 4.6;
  const accentMin = comfort === "high" ? 4.5 : 4.2;

  const baseText = dark ? "#F3F4F6" : "#111318";
  const baseMut = dark ? "#9CA3AF" : "#5B606E";

  const text = ensureWcagContrast(baseText, surfaces.bg, textMin, surfaces.panel);
  const mut = ensureWcagContrast(baseMut, surfaces.bg, mutMin, surfaces.panel);

  const normalizedAccent = parseHex(accentHex) ? toHex(...parseHex(accentHex)!) : "#FF4D3D";
  const tonedAccent = comfort === "soft" ? softenAccentHex(normalizedAccent, 0.16) : normalizedAccent;
  const accent = stabilizeButtonAccent(tonedAccent, surfaces.bg, surfaces.panel, accentMin);
  const onAccent = bestAccentInk(accent);

  const ok = ensureWcagContrast(dark ? "#10B981" : "#059669", surfaces.bg, 4.5, surfaces.panel);
  const warn = ensureWcagContrast(dark ? "#F59E0B" : "#B45309", surfaces.bg, 4.5, surfaces.panel);
  const danger = ensureWcagContrast(dark ? "#FF4D3D" : "#DC2626", surfaces.bg, 4.5, surfaces.panel);

  return {
    mode,
    comfort,
    bg: surfaces.bg,
    sidebar: surfaces.sidebar,
    panel: surfaces.panel,
    panel2: surfaces.panel2,
    line: surfaces.line,
    text,
    mut,
    accent,
    onAccent,
    ok,
    warn,
    danger,
  };
}

export function getContrastReport(palette: AutoContrastPalette): ContrastReport {
  const textRatio = Math.round(
    Math.min(contrastRatio(palette.text, palette.bg), contrastRatio(palette.text, palette.panel)) * 10
  ) / 10;
  const mutedRatio = Math.round(
    Math.min(contrastRatio(palette.mut, palette.bg), contrastRatio(palette.mut, palette.panel)) * 10
  ) / 10;
  const accentRatio = Math.round(
    Math.min(contrastRatio(palette.accent, palette.bg), contrastRatio(palette.accent, palette.panel)) * 10
  ) / 10;
  const accentButtonRatio = Math.round(contrastRatio(palette.onAccent, palette.accent) * 10) / 10;
  const grade = textRatio >= 7 && mutedRatio >= 4.5 ? "AAA" : "AA";
  return { textRatio, mutedRatio, accentRatio, accentButtonRatio, grade };
}
