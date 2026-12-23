import type { VisualThemeId } from '../../core/db/types';

export interface ThemeMeta {
  id: VisualThemeId;
  name: string;
  tagline: string;
  previewBg: string;
  previewCard: string;
  previewInk: string;
}

export const CLEAN_MINIMAL_THEME: ThemeMeta = {
  id: 'clean_minimal',
  name: 'Clean Minimal',
  tagline: 'Calm surfaces, crisp 1px borders',
  previewBg: '#f7f8fa',
  previewCard: '#ffffff',
  previewInk: '#111827',
};
