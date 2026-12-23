import { useState, type ReactNode } from 'react';
import { LayoutGrid, Lock, Settings, X } from 'lucide-react';
import { isFeatureEnabled } from '../../core/config/featureFlags';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';
import { useVaultStore } from '../../stores/useVaultStore';
import { PrivacyBlurButton } from '../../components/common/PrivacyBlurButton';
import { NAV_ITEMS } from './navItems';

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
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] glass-chrome px-3 py-2 flex items-center justify-between">
        <span className="font-semibold text-base tracking-tight">LifeLog OS</span>
        <div className="flex items-center gap-1">
          <PrivacyBlurButton compact />
          <button
            type="button"
            onClick={() => setActiveRoute('settings')}
            aria-label="Open settings"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--ink-secondary)] tactile-press"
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

      <main className="flex-1 p-3 pb-24 min-w-0">{children}</main>

      <nav className="fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border-subtle)] glass-chrome px-1 py-1 flex items-center justify-around">
        {bottomBar.map((item) => {
          const Icon = item.icon;
          const active = activeRoute === item.route;
          return (
            <button
              key={item.route}
              type="button"
              onClick={() => setActiveRoute(item.route)}
              className={`min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-2 rounded-[var(--radius-input)] text-[11px] font-medium tactile-press ${active ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'}`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setDrawerOpen((open) => !open)}
          aria-label="Open apps drawer"
          className={`min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-2 rounded-[var(--radius-input)] text-[11px] font-medium tactile-press ${drawerOpen ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'}`}
        >
          <LayoutGrid className="w-4 h-4" />
          <span>Apps</span>
        </button>
      </nav>

      {drawerOpen && (
        <div className="fixed inset-0 z-40 flex items-end bg-black/40" onClick={() => setDrawerOpen(false)}>
          <div
            className="w-full max-h-[96%] rounded-t-[var(--radius-modal)] border-t border-[var(--border-subtle)] glass-chrome p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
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
                    className={`min-h-[44px] flex flex-col items-center justify-center gap-1 rounded-[var(--radius-card)] border px-2 py-2.5 text-xs font-medium tactile-press ${active ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--ink-secondary)]'}`}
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
