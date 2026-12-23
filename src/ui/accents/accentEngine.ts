export interface AccentPreset {
  name: string;
  hex: string;
}

export const ACCENT_PRESETS: AccentPreset[] = [
  { name: 'Ocean Blue', hex: '#3B82F6' },
  { name: 'Pine Emerald', hex: '#10B981' },
  { name: 'Calm Indigo', hex: '#6366F1' },
  { name: 'Amber Focus', hex: '#D97706' },
  { name: 'Rose Slate', hex: '#E11D48' },
  { name: 'Teal Mist', hex: '#0D9488' },
  { name: 'Violet Ink', hex: '#7C3AED' },
  { name: 'Graphite', hex: '#475569' },
  { name: 'Terracotta', hex: '#EA580C' },
  { name: 'Sky Cyan', hex: '#0284C7' },
];

export function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean;
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(hexA: string, hexB: string): number {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function computeAccessibleInk(bgHex: string): '#FFFFFF' | '#09090B' {
  const whiteContrast = contrastRatio(bgHex, '#FFFFFF');
  const darkContrast = contrastRatio(bgHex, '#09090B');
  return whiteContrast >= darkContrast ? '#FFFFFF' : '#09090B';
}

export function darkenHex(hex: string, amount = 0.12): string {
  const [r, g, b] = hexToRgb(hex).map((v) =>
    Math.max(0, Math.round(v * (1 - amount))),
  );
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export function applyAccentTokens(hex: string): void {
  const valid = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(hex) ? hex : '#3B82F6';
  const [r, g, b] = hexToRgb(valid);
  const ink = computeAccessibleInk(valid);
  const root = document.documentElement;
  root.style.setProperty('--accent', valid);
  root.style.setProperty('--accent-hover', darkenHex(valid, 0.12));
  root.style.setProperty('--accent-soft', `rgba(${r}, ${g}, ${b}, 0.12)`);
  root.style.setProperty('--accent-ink', ink);
}
