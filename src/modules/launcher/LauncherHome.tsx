import { isFeatureEnabled } from '../../core/config/featureFlags';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';
import { NAV_ITEMS } from '../../ui/shells/navItems';

export function LauncherHome() {
  const flags = useSettingsStore((s) => s.settings.featureFlags);
  const setActiveRoute = useUiStore((s) => s.setActiveRoute);
  const appMode = useSettingsStore((s) => s.settings.appMode);

  const modules = NAV_ITEMS.filter(
    (item) =>
      item.route !== 'launcher' &&
      item.route !== 'settings' &&
      (!item.flag || isFeatureEnabled(flags, item.flag)),
  );

  return (
    <div className="space-y-6">
      <section className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
        <h1 className="text-xl font-semibold tracking-tight">LifeLog OS</h1>
        <p className="text-sm text-[var(--ink-secondary)] mt-1">
          Encrypted local-first workspace ({appMode === 'pro' ? 'Pro' : 'Essentials'} mode).
        </p>
      </section>

      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
        {modules.map((mod) => {
          const Icon = mod.icon;
          return (
            <button
              key={mod.route}
              type="button"
              onClick={() => setActiveRoute(mod.route)}
              className="flex flex-col items-start gap-3 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4 text-left hover:bg-[var(--surface-2)] transition-colors tactile-press"
            >
              <span className="p-2.5 rounded-[var(--radius-input)] bg-[var(--accent-soft)] text-[var(--accent)]">
                <Icon className="w-5 h-5" />
              </span>
              <span className="font-medium text-sm">{mod.label}</span>
            </button>
          );
        })}
      </section>
    </div>
  );
}
