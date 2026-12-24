import type { ReactNode } from 'react';
import { Lock } from 'lucide-react';
import { isFeatureEnabled } from '../../core/config/featureFlags';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUiStore, type OsModuleRoute } from '../../stores/useUiStore';
import { useVaultStore } from '../../stores/useVaultStore';
import { PrivacyBlurButton } from '../../components/common/PrivacyBlurButton';
import { AppLogo } from '../../components/ui/AppLogo';
import { NAV_ITEMS, type NavItemDef } from './navItems';
import { CommandSearchButton, ThemeModeToggle } from './ShellControls';

interface ShellProps {
  children: ReactNode;
}

const GROUPS: { title: string; routes: OsModuleRoute[] }[] = [
  { title: 'Workspace', routes: ['launcher', 'tasks', 'habits', 'focus', 'calendar', 'notes'] },
  { title: 'Reflect & Track', routes: ['review', 'lifelog', 'reports'] },
  { title: 'System', routes: ['settings'] },
];

export function SidebarStudioShell({ children }: ShellProps) {
  const activeRoute = useUiStore((s) => s.activeRoute);
  const setActiveRoute = useUiStore((s) => s.setActiveRoute);
  const flags = useSettingsStore((s) => s.settings.featureFlags);
  const header = useVaultStore((s) => s.header);
  const lock = useVaultStore((s) => s.lock);

  const visibleByRoute = new Map<OsModuleRoute, NavItemDef>(
    NAV_ITEMS.filter((i) => !i.flag || isFeatureEnabled(flags, i.flag)).map((i) => [i.route, i]),
  );

  return (
    <div className="min-h-screen flex bg-[var(--canvas)] text-[var(--ink-primary)] overflow-x-hidden">
      <aside className="w-64 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--surface-1)] flex flex-col p-3.5 gap-4">
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => setActiveRoute('launcher')}
            className="px-1.5 py-1 rounded-[var(--radius-input)] tactile-press"
          >
            <AppLogo size="md" />
          </button>
          <CommandSearchButton variant="rail" />
        </div>

        <nav className="flex-1 overflow-y-auto space-y-4">
          {GROUPS.map((group) => {
            const items = group.routes
              .map((r) => visibleByRoute.get(r))
              .filter((x): x is NavItemDef => Boolean(x));
            if (items.length === 0) return null;
            return (
              <div key={group.title} className="space-y-1">
                <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                  {group.title}
                </p>
                <div className="flex flex-col gap-0.5">
                  {items.map((item) => {
                    const Icon = item.icon;
                    const active = activeRoute === item.route;
                    return (
                      <button
                        key={item.route}
                        type="button"
                        onClick={() => setActiveRoute(item.route)}
                        className={`flex items-center gap-2.5 rounded-[var(--radius-input)] px-2.5 py-2 text-sm transition-colors tactile-press ${
                          active
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                            : 'font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--ink-primary)]'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`w-1.5 h-1.5 rounded-full shrink-0 transition-opacity ${
                            active ? 'bg-[var(--accent)] opacity-100' : 'opacity-0'
                          }`}
                        />
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="pt-2 border-t border-[var(--border-subtle)] flex flex-col gap-1">
          <ThemeModeToggle label="Toggle Theme" />
          <PrivacyBlurButton label="Privacy Blur" />
          {header?.protectionMode === 'password' && (
            <button
              type="button"
              onClick={() => lock('manual')}
              className="flex items-center gap-2.5 rounded-[var(--radius-input)] px-3 py-2 text-sm text-[var(--ink-secondary)] hover:bg-[var(--surface-2)] tactile-press"
            >
              <Lock className="w-4 h-4 shrink-0" />
              <span>Lock Vault</span>
            </button>
          )}
        </div>
      </aside>

      <main className="flex-1 min-w-0 p-6 overflow-y-auto">
        <div key={activeRoute} className="max-w-6xl mx-auto animate-page-enter">
          {children}
        </div>
      </main>
    </div>
  );
}
