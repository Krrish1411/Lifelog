import type { ReactNode } from 'react';
import { Eye, EyeOff, Lock, Settings } from 'lucide-react';
import { isFeatureEnabled } from '../../core/config/featureFlags';
import { useFeatureFlag, useSettingsStore } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';
import { useVaultStore } from '../../stores/useVaultStore';
import { NAV_ITEMS } from './navItems';

interface ShellProps {
  children: ReactNode;
}

export function LauncherGridShell({ children }: ShellProps) {
  const activeRoute = useUiStore((s) => s.activeRoute);
  const setActiveRoute = useUiStore((s) => s.setActiveRoute);
  const privacyOverride = useUiStore((s) => s.privacyBlurOverride);
  const togglePrivacy = useUiStore((s) => s.togglePrivacyBlurOverride);
  const flags = useSettingsStore((s) => s.settings.featureFlags);
  const showPrivacy = useFeatureFlag('ui.privacyBlurButton');
  const header = useVaultStore((s) => s.header);
  const lock = useVaultStore((s) => s.lock);

  const visibleNav = NAV_ITEMS.filter((i) => !i.flag || isFeatureEnabled(flags, i.flag));

  return (
    <div className="min-h-screen flex flex-col bg-[var(--canvas)] text-[var(--ink-primary)] overflow-x-hidden">
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] glass-chrome px-4 py-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setActiveRoute('launcher')}
          className="font-semibold tracking-tight text-base flex items-center gap-2 tactile-press"
        >
          <span>LifeLog OS</span>
        </button>

        <nav className="hidden md:flex items-center gap-1 overflow-x-auto">
          {visibleNav.slice(0, -1).map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => setActiveRoute(item.route)}
                className={`flex items-center gap-1.5 rounded-[var(--radius-pill)] px-3 py-1.5 text-sm font-medium transition-colors tactile-press ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-2)]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-1.5">
          {showPrivacy && (
            <button
              type="button"
              onClick={togglePrivacy}
              aria-label="Toggle privacy blur"
              className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-[var(--radius-input)] border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--surface-2)] tactile-press"
            >
              {privacyOverride ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={() => setActiveRoute('settings')}
            aria-label="Open settings"
            className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-[var(--radius-input)] border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--surface-2)] tactile-press"
          >
            <Settings className="w-4 h-4" />
          </button>
          {header?.protectionMode === 'password' && (
            <button
              type="button"
              onClick={() => lock('manual')}
              aria-label="Lock vault"
              className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-[var(--radius-input)] border border-[var(--border-subtle)] text-[var(--ink-secondary)] hover:bg-[var(--surface-2)] tactile-press"
            >
              <Lock className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto p-4 sm:p-6">{children}</main>
    </div>
  );
}
