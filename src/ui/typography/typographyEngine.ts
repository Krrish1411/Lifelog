import type { UserSettings } from '../../core/db/types';

export function applyTypographyTokens(
  fontFamily: UserSettings['fontFamily'],
  fontSizePx: number,
  customFontName?: string | null,
): void {
  const clamped = Math.min(18, Math.max(13, fontSizePx));
  const root = document.documentElement;
  root.style.setProperty('--font-size-base', `${clamped}px`);

  if (fontFamily === 'custom' && customFontName) {
    root.style.setProperty(
      '--font-sans',
      `'${customFontName}', 'Inter', system-ui, sans-serif`,
    );
  } else if (fontFamily === 'system') {
    root.style.setProperty('--font-sans', 'system-ui, -apple-system, sans-serif');
  } else if (fontFamily === 'serif') {
    root.style.setProperty('--font-sans', "Georgia, Cambria, 'Times New Roman', serif");
  } else {
    root.style.setProperty(
      '--font-sans',
      "'Inter', ui-sans-serif, system-ui, -apple-system, sans-serif",
    );
  }
}
