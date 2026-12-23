import type { ColorMode, DensityLevel, MotionLevel, VisualThemeId } from '../../core/db/types';
import { getPlatformBridge } from '../../platform/PlatformBridge';
import { CLEAN_MINIMAL_THEME, type ThemeMeta } from './cleanMinimal';
import { LIQUID_GLASS_THEME } from './liquidGlass';
import { WARM_PAPER_THEME } from './warmPaper';
import { HIGH_CONTRAST_THEME } from './highContrast';
import { AMOLED_BLACK_THEME } from './amoledBlack';

export const ALL_THEMES: ThemeMeta[] = [
  CLEAN_MINIMAL_THEME,
  LIQUID_GLASS_THEME,
  WARM_PAPER_THEME,
  HIGH_CONTRAST_THEME,
  AMOLED_BLACK_THEME,
];

let lastAppliedMode: 'light' | 'dark' | null = null;

export function resolveColorMode(mode: ColorMode, theme: VisualThemeId): 'light' | 'dark' {
  if (theme === 'amoled_black') return 'dark';
  if (mode === 'system') {
    if (typeof window !== 'undefined' && window.matchMedia) {
      return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
    }
    return 'light';
  }
  return mode;
}

export function applyThemeAttributes(opts: {
  theme: VisualThemeId;
  colorMode: ColorMode;
  motionLevel: MotionLevel;
  density: DensityLevel;
}): 'light' | 'dark' {
  const resolvedMode = resolveColorMode(opts.colorMode, opts.theme);
  const root = document.documentElement;
  root.dataset.theme = opts.theme;
  root.dataset.mode = resolvedMode;
  root.dataset.motion = opts.motionLevel;
  root.dataset.density = opts.density;

  if (resolvedMode !== lastAppliedMode) {
    lastAppliedMode = resolvedMode;
    void getPlatformBridge().then((b) => b.setStatusBarTheme(resolvedMode));
  }
  return resolvedMode;
}
