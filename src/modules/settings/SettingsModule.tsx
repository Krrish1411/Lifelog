import { useState, type ReactNode } from 'react';
import {
  Bell,
  ChevronDown,
  HardDrive,
  Info,
  Keyboard,
  Palette,
  Settings,
  Shield,
  Sliders,
  Trash2,
} from 'lucide-react';
import { PageHeader } from '../../components/ui/PageHeader';
import { SegmentedControl } from '../../components/ui/SegmentedControl';
import { FEATURE_FLAG_CATALOG, isFeatureEnabled } from '../../core/config/featureFlags';
import type { ColorMode, DensityLevel, LayoutShellId, MotionLevel } from '../../core/db/types';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useVaultStore } from '../../stores/useVaultStore';
import { ACCENT_PRESETS } from '../../ui/accents/accentEngine';
import { MODULE_TINT_HEX } from '../../ui/accents/moduleTints';
import { ALL_THEMES } from '../../ui/themes/themeRegistry';
import { NotificationSettingsTab } from './NotificationSettingsTab';
import { SecuritySettingsTab } from './SecuritySettingsTab';
import { TrashBinView } from './TrashBinView';
import { AboutUpdatesPanel } from './components/AboutUpdatesPanel';
import { BackupSettingsPanel } from './components/BackupSettingsPanel';
import { ShortcutsSettingsPanel } from './components/ShortcutsSettingsPanel';

type SettingsTabId = 'appearance' | 'features' | 'notifications' | 'security' | 'backup' | 'shortcuts' | 'trash' | 'about';

const SETTINGS_TABS: { id: SettingsTabId; label: string; icon: ReactNode }[] = [
  { id: 'appearance', label: 'Appearance', icon: <Palette className="w-4 h-4 shrink-0" /> },
  { id: 'features', label: 'Features', icon: <Sliders className="w-4 h-4 shrink-0" /> },
  { id: 'notifications', label: 'Notifications', icon: <Bell className="w-4 h-4 shrink-0" /> },
  { id: 'security', label: 'Security', icon: <Shield className="w-4 h-4 shrink-0" /> },
  { id: 'backup', label: 'Backup', icon: <HardDrive className="w-4 h-4 shrink-0" /> },
  { id: 'shortcuts', label: 'Shortcuts', icon: <Keyboard className="w-4 h-4 shrink-0" /> },
  { id: 'trash', label: 'Trash Bin', icon: <Trash2 className="w-4 h-4 shrink-0" /> },
  { id: 'about', label: 'About', icon: <Info className="w-4 h-4 shrink-0" /> },
];

export function SettingsModule() {
  const [tab, setTab] = useState<SettingsTabId>('appearance');
  const [openCat, setOpenCat] = useState<string>('Modules');
  const settings = useSettingsStore((s) => s.settings);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const setAppMode = useSettingsStore((s) => s.setAppMode);
  const toggleFlag = useSettingsStore((s) => s.toggleFeatureFlag);
  const dek = useVaultStore((s) => s.dek);

  const categories = Array.from(new Set(FEATURE_FLAG_CATALOG.map((f) => f.category)));

  return (
    <div className="space-y-6 max-w-5xl">
      <PageHeader
        title="Settings"
        subtitle="Customize appearance, modular feature flags, vault security, backups, and shortcuts."
        icon={<Settings className="w-5 h-5" />}
        tintHex={MODULE_TINT_HEX.settings}
      />

      <div className="flex md:hidden items-center gap-1.5 overflow-x-auto pb-1">
        {SETTINGS_TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 tactile-press ${
              tab === item.id
                ? 'bg-[var(--accent)] text-[var(--accent-ink)] font-semibold'
                : 'border border-[var(--border-subtle)] bg-[var(--surface-1)] text-[var(--ink-secondary)]'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-col md:flex-row gap-6 items-start">
        <aside className="hidden md:flex flex-col gap-1 w-48 shrink-0 sticky top-20">
          {SETTINGS_TABS.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex items-center gap-2.5 rounded-[var(--radius-input)] px-3 py-2 text-sm text-left transition-colors tactile-press ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                    : 'font-medium text-[var(--ink-secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {item.icon}
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </aside>

        <div className="flex-1 min-w-0 w-full">
          {tab === 'appearance' && (
            <div className="surface-card p-5 sm:p-6 space-y-5">
              <div>
                <p className="text-xs font-semibold text-[var(--ink-secondary)] mb-2">Layout Shell</p>
                <div className="flex flex-wrap gap-2">
                  {([
                    ['launcher_grid', 'Launcher Grid'],
                    ['sidebar_studio', 'Sidebar Studio'],
                    ['compact_mobile', 'Compact Mobile'],
                  ] as [LayoutShellId, string][]).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => void updateSettings({ layoutShell: id }, dek)}
                      className={`rounded-[var(--radius-input)] border px-3.5 py-2 text-xs font-medium tactile-press ${
                        settings.layoutShell === id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                          : 'border-[var(--border-subtle)] hover:bg-[var(--surface-2)]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-[var(--ink-secondary)] mb-2">Visual Theme</p>
                <div className="flex flex-wrap gap-2">
                  {ALL_THEMES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => void updateSettings({ visualTheme: t.id }, dek)}
                      className={`rounded-[var(--radius-input)] border px-3.5 py-2 text-xs font-medium tactile-press ${
                        settings.visualTheme === t.id
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                          : 'border-[var(--border-subtle)] hover:bg-[var(--surface-2)]'
                      }`}
                    >
                      {t.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4 pt-1 border-t border-[var(--border-subtle)]">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-semibold text-[var(--ink-secondary)]">Color Mode</span>
                  <SegmentedControl<ColorMode>
                    ariaLabel="Color Mode"
                    value={settings.colorMode}
                    onChange={(v) => void updateSettings({ colorMode: v }, dek)}
                    options={[
                      { id: 'light', label: 'Light' },
                      { id: 'dark', label: 'Dark' },
                      { id: 'system', label: 'System' },
                    ]}
                  />
                </div>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-semibold text-[var(--ink-secondary)]">Density</span>
                  <SegmentedControl<DensityLevel>
                    ariaLabel="Density"
                    value={settings.density}
                    onChange={(v) => void updateSettings({ density: v }, dek)}
                    options={[
                      { id: 'compact', label: 'Compact' },
                      { id: 'comfortable', label: 'Comfortable' },
                      { id: 'spacious', label: 'Spacious' },
                    ]}
                  />
                </div>
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <span className="text-xs font-semibold text-[var(--ink-secondary)]">Motion</span>
                  <SegmentedControl<MotionLevel>
                    ariaLabel="Motion"
                    value={settings.motionLevel}
                    onChange={(v) => void updateSettings({ motionLevel: v }, dek)}
                    options={[
                      { id: 'snappy', label: 'Snappy' },
                      { id: 'fluid', label: 'Fluid' },
                      { id: 'none', label: 'None' },
                    ]}
                  />
                </div>
              </div>

              <div className="pt-1 border-t border-[var(--border-subtle)]">
                <p className="text-xs font-semibold text-[var(--ink-secondary)] mb-2">Accent Color</p>
                <div className="flex flex-wrap gap-2">
                  {ACCENT_PRESETS.map((p) => (
                    <button
                      key={p.hex}
                      type="button"
                      aria-label={p.name}
                      onClick={() => void updateSettings({ accentHex: p.hex }, dek)}
                      className={`w-7 h-7 rounded-full border-2 transition-transform tactile-press ${
                        settings.accentHex.toLowerCase() === p.hex.toLowerCase()
                          ? 'border-[var(--ink-primary)] scale-110'
                          : 'border-transparent'
                      }`}
                      style={{ backgroundColor: p.hex }}
                    />
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'features' && (
            <div className="space-y-3">
              <div className="surface-card flex items-center justify-between p-4">
                <span className="text-sm font-medium">App Mode Preset</span>
                <SegmentedControl<'essentials' | 'pro'>
                  ariaLabel="App Mode Preset"
                  value={settings.appMode}
                  onChange={(m) => void setAppMode(m, dek)}
                  options={[
                    { id: 'essentials', label: 'Essentials' },
                    { id: 'pro', label: 'Pro' },
                  ]}
                />
              </div>

              {categories.map((cat) => {
                const expanded = openCat === cat;
                const items = FEATURE_FLAG_CATALOG.filter((f) => f.category === cat);
                return (
                  <div key={cat} className="surface-card overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setOpenCat(expanded ? '' : cat)}
                      className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium hover:bg-[var(--surface-2)]/60 transition-colors"
                    >
                      <span>{cat}</span>
                      <ChevronDown className={`w-4 h-4 transition-transform ${expanded ? 'rotate-180' : ''}`} />
                    </button>
                    <div className="grid transition-[grid-template-rows] duration-200" style={{ gridTemplateRows: expanded ? '1fr' : '0fr' }}>
                      <div className="overflow-hidden divide-y divide-[var(--border-subtle)]">
                        {items.map((flag) => {
                          const on = isFeatureEnabled(settings.featureFlags, flag.key);
                          return (
                            <label key={flag.key} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs cursor-pointer hover:bg-[var(--surface-2)]/40">
                              <div>
                                <div className="font-medium text-[var(--ink-primary)]">{flag.label}</div>
                                <div className="text-[var(--ink-muted)]">{flag.description}</div>
                              </div>
                              <input
                                type="checkbox"
                                checked={on}
                                onChange={(e) => void toggleFlag(flag.key, e.target.checked, dek)}
                                className="w-4 h-4 accent-[var(--accent)] shrink-0"
                              />
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'notifications' && <NotificationSettingsTab />}
          {tab === 'security' && <SecuritySettingsTab />}
          {tab === 'backup' && <BackupSettingsPanel />}
          {tab === 'shortcuts' && <ShortcutsSettingsPanel />}
          {tab === 'trash' && <TrashBinView />}
          {tab === 'about' && <AboutUpdatesPanel />}
        </div>
      </div>
    </div>
  );
}
