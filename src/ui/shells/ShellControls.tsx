import { Moon, Search, Sun } from 'lucide-react';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';
import { useVaultStore } from '../../stores/useVaultStore';
import { resolveColorMode } from '../themes/themeRegistry';

interface ThemeModeToggleProps {
  compact?: boolean;
  label?: string;
}

export function ThemeModeToggle({ compact = false, label }: ThemeModeToggleProps) {
  const colorMode = useSettingsStore((s) => s.settings.colorMode);
  const visualTheme = useSettingsStore((s) => s.settings.visualTheme);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const dek = useVaultStore((s) => s.dek);

  const resolved = resolveColorMode(colorMode, visualTheme);
  const isDark = resolved === 'dark';

  const handleToggle = () => {
    const nextMode = isDark ? 'light' : 'dark';
    const nextTheme = visualTheme === 'amoled_black' && nextMode === 'light' ? 'clean_minimal' : visualTheme;
    void updateSettings({ colorMode: nextMode, visualTheme: nextTheme }, dek);
  };

  if (label) {
    return (
      <button
        type="button"
        onClick={handleToggle}
        aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
        className="flex items-center gap-2.5 rounded-[var(--radius-input)] px-3 py-2 text-sm text-[var(--ink-secondary)] hover:bg-[var(--surface-2)] transition-colors tactile-press"
      >
        <span className="relative w-4 h-4 shrink-0">
          <Sun
            className={`w-4 h-4 absolute inset-0 transition-opacity duration-150 ${
              isDark ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <Moon
            className={`w-4 h-4 absolute inset-0 transition-opacity duration-150 ${
              isDark ? 'opacity-0' : 'opacity-100'
            }`}
          />
        </span>
        <span>{isDark ? 'Light Mode' : 'Dark Mode'}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleToggle}
      aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
      className={`${
        compact
          ? 'min-w-[44px] min-h-[44px]'
          : 'p-2 min-w-[40px] min-h-[40px] border border-[var(--border-subtle)]'
      } flex items-center justify-center rounded-[var(--radius-input)] text-[var(--ink-secondary)] hover:bg-[var(--surface-2)] transition-colors tactile-press`}
    >
      <span className="relative w-4 h-4">
        <Sun
          className={`w-4 h-4 absolute inset-0 transition-opacity duration-150 ${
            isDark ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <Moon
          className={`w-4 h-4 absolute inset-0 transition-opacity duration-150 ${
            isDark ? 'opacity-0' : 'opacity-100'
          }`}
        />
      </span>
    </button>
  );
}

interface CommandSearchButtonProps {
  variant?: 'pill' | 'rail' | 'icon';
}

export function CommandSearchButton({ variant = 'pill' }: CommandSearchButtonProps) {
  const setCommandPaletteOpen = useUiStore((s) => s.setCommandPaletteOpen);

  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={() => setCommandPaletteOpen(true)}
        aria-label="Open command palette"
        className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--ink-secondary)] hover:bg-[var(--surface-2)] tactile-press"
      >
        <Search className="w-4 h-4" />
      </button>
    );
  }

  if (variant === 'rail') {
    return (
      <button
        type="button"
        onClick={() => setCommandPaletteOpen(true)}
        className="w-full flex items-center justify-between gap-2 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-xs text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] transition-colors tactile-press"
      >
        <span className="flex items-center gap-2 truncate">
          <Search className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Search / Jump...</span>
        </span>
        <kbd className="font-mono text-[10px] rounded px-1.5 py-0.5 bg-[var(--surface-1)] border border-[var(--border-subtle)] shrink-0">
          ⌘K
        </kbd>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => setCommandPaletteOpen(true)}
      aria-label="Search or run command"
      className="hidden sm:inline-flex items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-1.5 text-xs text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)] transition-colors tactile-press min-h-[38px]"
    >
      <Search className="w-3.5 h-3.5 shrink-0" />
      <span>Search...</span>
      <kbd className="font-mono text-[10px] rounded px-1.5 py-0.5 bg-[var(--surface-1)] border border-[var(--border-subtle)]">
        ⌘K
      </kbd>
    </button>
  );
}
