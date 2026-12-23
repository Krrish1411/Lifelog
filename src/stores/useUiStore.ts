import { create } from 'zustand';

export type OsModuleRoute =
  | 'launcher'
  | 'tasks'
  | 'habits'
  | 'focus'
  | 'calendar'
  | 'notes'
  | 'review'
  | 'lifelog'
  | 'reports'
  | 'settings';

export interface ToastItem {
  id: string;
  message: string;
  tone?: 'info' | 'success' | 'warning' | 'danger';
  actionLabel?: string;
  onAction?: () => void;
}

interface UiState {
  activeRoute: OsModuleRoute;
  secondaryRoute: OsModuleRoute | null;
  commandPaletteOpen: boolean;
  privacyBlurOverride: boolean | null;
  toasts: ToastItem[];
  setActiveRoute: (route: OsModuleRoute) => void;
  setSecondaryRoute: (route: OsModuleRoute | null) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  togglePrivacyBlurOverride: () => void;
  pushToast: (toast: Omit<ToastItem, 'id'>, durationMs?: number) => void;
  dismissToast: (id: string) => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeRoute: 'launcher',
  secondaryRoute: null,
  commandPaletteOpen: false,
  privacyBlurOverride: null,
  toasts: [],
  setActiveRoute: (route) => set({ activeRoute: route }),
  setSecondaryRoute: (route) => set({ secondaryRoute: route }),
  setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
  togglePrivacyBlurOverride: () =>
    set((s) => ({ privacyBlurOverride: !(s.privacyBlurOverride ?? false) })),
  pushToast: (toast, durationMs = 4500) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    set((s) => ({ toasts: [...s.toasts.slice(-4), { ...toast, id }] }));
    if (durationMs > 0) {
      window.setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, durationMs);
    }
  },
  dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));
