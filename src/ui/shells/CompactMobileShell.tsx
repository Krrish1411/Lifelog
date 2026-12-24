import { useState, type ReactNode } from 'react';
import { LayoutGrid, Lock, Settings, X } from 'lucide-react';
import { isFeatureEnabled } from '../../core/config/featureFlags';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';
import { useVaultStore } from '../../stores/useVaultStore';
import { PrivacyBlurButton } from '../../components/common/PrivacyBlurButton';
import { AppLogo } from '../../components/ui/AppLogo';
import { NAV_ITEMS } from './navItems';
import { CommandSearchButton, ThemeModeToggle } from './ShellControls';

interface ShellProps {
  children: ReactNode;
}

export function CompactMobileShell({ children }: ShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const activeRoute = useUiStore((s) => s.activeRoute);
  const setActiveRoute = useUiStore((s) => s.setActiveRoute);
  const flags = useSettingsStore((s) => s.settings.featureFlags);
  const header = useVaultStore((s) => s.header);
  const lock = useVaultStore((s) => s.lock);

  const visibleNav = NAV_ITEMS.filter((i) => !i.flag || isFeatureEnabled(flags, i.flag));
  const bottomBar = visibleNav.filter((i) => i.route !== 'settings').slice(0, 4);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--canvas)] text-[var(--ink-primary)] overflow-x-hidden">
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] glass-chrome px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setActiveRoute('launcher')}
          aria-label="Go to Home"
          className="flex items-center gap-2 tactile-press rounded-[var(--radius-input)] px-1 py-1"
        >
          <AppLogo size="sm" compact />
          <span className="font-semibold text-sm tracking-tight">LifeLog</span>
        </button>

        <div className="flex items-center gap-0.5 shrink-0">
          <CommandSearchButton variant="icon" />
          <ThemeModeToggle compact />
          <PrivacyBlurButton compact />
          <button
            type="button"
            onClick={() => setActiveRoute('settings')}
            aria-label="Open settings"
            className={`min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[var(--radius-input)] tactile-press ${
              activeRoute === 'settings' ? 'text-[var(--accent)] bg-[var(--accent-soft)]' : 'text-[var(--ink-secondary)]'
            }`}
          >
            <Settings className="w-4 h-4" />
          </button>
          {header?.protectionMode === 'password' && (
            <button
              type="button"
              onClick={() => lock('manual')}
              aria-label="Lock vault"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--ink-secondary)] tactile-press"
            >
              <Lock className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 p-3 pb-24 min-w-0">
        <div key={activeRoute} className="animate-page-enter">
          {children}
        </div>
      </main>

      <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border-subtle)] glass-chrome px-1.5 pt-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))] flex items-center justify-around gap-1">
        {bottomBar.map((item) => {
          const Icon = item.icon;
          const active = activeRoute === item.route;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => setActiveRoute(item.route)}
              className={`min-w-[44px] min-h-[44px] flex-1 flex flex-col items-center justify-center gap-0.5 px-1.5 py-1 rounded-[var(--radius-input)] text-[11px] font-medium transition-colors tactile-press ${
                active
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                  : 'text-[var(--ink-muted)]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen((open) => !open)}
          aria-label="Open apps drawer"
          className={`min-w-[44px] min-h-[44px] flex-1 flex flex-col items-center justify-center gap-0.5 px-1.5 py-1 rounded-[var(--radius-input)] text-[11px] font-medium transition-colors tactile-press ${
            drawerOpen ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold' : 'text-[var(--ink-muted)]'
          }`}
        >
          <LayoutGrid className="w-4 h-4 shrink-0" />
          <span>Apps</span>
        </button>
      </nav>

      {drawerOpen && (
        <div
          className="fixed inset-0 z-40 flex items-end backdrop-blur-xs bg-black/45"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            className="animate-modal-enter w-full max-h-[96%] rounded-t-[var(--radius-modal)] border-t border-[var(--border-subtle)] glass-chrome px-4 pt-2.5 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3 shadow-[var(--shadow-modal)]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-10 h-1 rounded-full bg-[var(--border-strong)] mx-auto" />
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold">All Apps</span>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Close apps drawer"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--ink-secondary)] tactile-press"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {visibleNav.map((item) => {
                const Icon = item.icon;
                const active = activeRoute === item.route;
                return (
                  <button
                    key={item.route}
                    type="button"
                    onClick={() => {
                      setActiveRoute(item.route);
                      setDrawerOpen(false);
                    }}
                    className={`min-h-[44px] flex flex-col items-center justify-center gap-1 rounded-[var(--radius-card)] border px-2 py-2.5 text-xs font-medium tactile-press ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--ink-secondary)]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span className="truncate max-w-full">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
