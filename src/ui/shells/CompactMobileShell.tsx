import type { ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { isFeatureEnabled } from '../../core/config/featureFlags';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';
import { useVaultStore } from '../../stores/useVaultStore';
import { NAV_ITEMS } from './navItems';

interface ShellProps {
  children: ReactNode;
}

export function CompactMobileShell({ children }: ShellProps) {
  const activeRoute = useUiStore((s) => s.activeRoute);
  const setActiveRoute = useUiStore((s) => s.setActiveRoute);
  const flags = useSettingsStore((s) => s.settings.featureFlags);
  const lock = useVaultStore((s) => s.lock);

  const visibleNav = NAV_ITEMS.filter((i) => !i.flag || isFeatureEnabled(flags, i.flag));
  const bottomBar = visibleNav.slice(0, 5);

  return (
    <div className="min-h-screen flex flex-col bg-[var(--canvas)] text-[var(--ink-primary)] overflow-x-hidden">
      <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] glass-chrome px-3 py-2.5 flex items-center justify-between">
        <span className="font-semibold text-base tracking-tight">LifeLog OS</span>
        <button
          type="button"
          onClick={() => lock('manual')}
          aria-label="Lock vault"
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-[var(--radius-input)] text-[var(--ink-secondary)] tactile-press"
        >
          <Lock className="w-4 h-4" />
        </button>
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
              className={`min-w-[44px] min-h-[44px] flex flex-col items-center justify-center gap-0.5 px-2 rounded-[var(--radius-input)] text-[11px] font-medium tactile-press ${
                active ? 'text-[var(--accent)]' : 'text-[var(--ink-muted)]'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
