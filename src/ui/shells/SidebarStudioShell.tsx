import type { ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { isFeatureEnabled } from '../../core/config/featureFlags';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';
import { useVaultStore } from '../../stores/useVaultStore';
import { PrivacyBlurButton } from '../../components/common/PrivacyBlurButton';
import { NAV_ITEMS } from './navItems';

interface ShellProps {
  children: ReactNode;
}

export function SidebarStudioShell({ children }: ShellProps) {
  const activeRoute = useUiStore((s) => s.activeRoute);
  const setActiveRoute = useUiStore((s) => s.setActiveRoute);
  const flags = useSettingsStore((s) => s.settings.featureFlags);
  const header = useVaultStore((s) => s.header);
  const lock = useVaultStore((s) => s.lock);

  const visibleNav = NAV_ITEMS.filter((i) => !i.flag || isFeatureEnabled(flags, i.flag));

  return (
    <div className="min-h-screen flex bg-[var(--canvas)] text-[var(--ink-primary)] overflow-x-hidden">
      <aside className="w-56 shrink-0 border-r border-[var(--border-subtle)] glass-chrome flex flex-col p-3 gap-1">
        <div className="px-3 py-2 font-semibold tracking-tight text-base">LifeLog OS</div>
        <nav className="flex-1 flex flex-col gap-0.5 mt-1">
          {visibleNav.map((item) => {
            const Icon = item.icon;
            const active = activeRoute === item.route;
            return (
              <button
                key={item.route}
                type="button"
                onClick={() => setActiveRoute(item.route)}
                className={`flex items-center gap-2.5 rounded-[var(--radius-input)] px-3 py-2 text-sm font-medium transition-colors tactile-press ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--ink-secondary)] hover:bg-[var(--surface-2)]'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>
        <PrivacyBlurButton label="Privacy Blur" />
        {header?.protectionMode === 'password' && (
          <button
            type="button"
            onClick={() => lock('manual')}
            className="flex items-center gap-2.5 rounded-[var(--radius-input)] px-3 py-2 text-sm text-[var(--ink-secondary)] hover:bg-[var(--surface-2)] tactile-press"
          >
            <Lock className="w-4 h-4" />
            <span>Lock Vault</span>
          </button>
        )}
      </aside>

      <main className="flex-1 min-w-0 p-6 overflow-y-auto">{children}</main>
    </div>
  );
}
