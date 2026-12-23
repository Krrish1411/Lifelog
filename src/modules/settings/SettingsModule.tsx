import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { FEATURE_FLAG_CATALOG, isFeatureEnabled } from '../../core/config/featureFlags';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useVaultStore } from '../../stores/useVaultStore';
import { ALL_THEMES } from '../../ui/themes/themeRegistry';
import { ACCENT_PRESETS } from '../../ui/accents/accentEngine';
import type { ColorMode, DensityLevel, LayoutShellId, MotionLevel } from '../../core/db/types';

export function SettingsModule() {
  const [tab, setTab] = useState<'appearance' | 'features' | 'security'>('appearance');
  const [openCat, setOpenCat] = useState<string>('Modules');
  const settings = useSettingsStore((s) => s.settings);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const setAppMode = useSettingsStore((s) => s.setAppMode);
  const toggleFlag = useSettingsStore((s) => s.toggleFeatureFlag);
  const dek = useVaultStore((s) => s.dek);
  const lock = useVaultStore((s) => s.lock);

  const categories = Array.from(new Set(FEATURE_FLAG_CATALOG.map((f) => f.category)));

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-xl font-semibold">Settings</h1>
        <div className="flex gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-1">
          {(['appearance', 'features', 'security'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-[var(--radius-pill)] px-3 py-1.5 text-xs font-medium capitalize tactile-press ${
                tab === t
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'text-[var(--ink-secondary)]'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      {tab === 'appearance' && (
        <div className="space-y-4 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5">
          <div>
            <p className="text-xs font-medium text-[var(--ink-secondary)] mb-2">Layout Shell</p>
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
                  className={`rounded-[var(--radius-input)] border px-3 py-2 text-xs font-medium tactile-press ${
                    settings.layoutShell === id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-[var(--ink-secondary)] mb-2">Visual Theme</p>
            <div className="flex flex-wrap gap-2">
              {ALL_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => void updateSettings({ visualTheme: t.id }, dek)}
                  className={`rounded-[var(--radius-input)] border px-3 py-2 text-xs font-medium tactile-press ${
                    settings.visualTheme === t.id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)]'
                  }`}
                >
                  {t.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-3 gap-3">
            <div>
              <p className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">Color Mode</p>
              <select
                value={settings.colorMode}
                onChange={(e) => void updateSettings({ colorMode: e.target.value as ColorMode }, dek)}
                className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2 text-xs"
              >
                <option value="light">Light</option>
                <option value="dark">Dark</option>
                <option value="system">System</option>
              </select>
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">Density</p>
              <select
                value={settings.density}
                onChange={(e) => void updateSettings({ density: e.target.value as DensityLevel }, dek)}
                className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2 text-xs"
              >
                <option value="compact">Compact</option>
                <option value="comfortable">Comfortable</option>
                <option value="spacious">Spacious</option>
              </select>
            </div>
            <div>
              <p className="text-xs font-medium text-[var(--ink-secondary)] mb-1.5">Motion</p>
              <select
                value={settings.motionLevel}
                onChange={(e) => void updateSettings({ motionLevel: e.target.value as MotionLevel }, dek)}
                className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2 text-xs"
              >
                <option value="snappy">Snappy</option>
                <option value="fluid">Fluid</option>
                <option value="none">None</option>
              </select>
            </div>
          </div>

          <div>
            <p className="text-xs font-medium text-[var(--ink-secondary)] mb-2">Accent Color</p>
            <div className="flex flex-wrap gap-2">
              {ACCENT_PRESETS.map((p) => (
                <button
                  key={p.hex}
                  type="button"
                  aria-label={p.name}
                  onClick={() => void updateSettings({ accentHex: p.hex }, dek)}
                  className={`w-7 h-7 rounded-full border-2 tactile-press ${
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
          <div className="flex items-center justify-between rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4">
            <span className="text-sm font-medium">App Mode Preset</span>
            <div className="flex gap-2">
              {(['essentials', 'pro'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => void setAppMode(m, dek)}
                  className={`rounded-[var(--radius-input)] border px-3 py-1.5 text-xs font-medium capitalize tactile-press ${
                    settings.appMode === m
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)]'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {categories.map((cat) => {
            const expanded = openCat === cat;
            const items = FEATURE_FLAG_CATALOG.filter((f) => f.category === cat);
            return (
              <div
                key={cat}
                className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => setOpenCat(expanded ? '' : cat)}
                  className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium"
                >
                  <span>{cat}</span>
                  <ChevronDown
                    className={`w-4 h-4 transition-transform ${expanded ? 'rotate-180' : ''}`}
                  />
                </button>
                <div
                  className="grid transition-[grid-template-rows] duration-200"
                  style={{ gridTemplateRows: expanded ? '1fr' : '0fr' }}
                >
                  <div className="overflow-hidden divide-y divide-[var(--border-subtle)]">
                    {items.map((flag) => {
                      const on = isFeatureEnabled(settings.featureFlags, flag.key);
                      return (
                        <label
                          key={flag.key}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs cursor-pointer"
                        >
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

      {tab === 'security' && (
        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-medium">Auto-lock timer</p>
              <p className="text-xs text-[var(--ink-muted)]">Locks your AES-256 vault after inactivity.</p>
            </div>
            <select
              value={settings.autoLockMinutes}
              onChange={(e) =>
                void updateSettings(
                  { autoLockMinutes: Number(e.target.value) as 0 | 1 | 5 | 15 | 30 | -1 },
                  dek,
                )
              }
              className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2 text-xs"
            >
              <option value={0}>Immediate</option>
              <option value={1}>1 min</option>
              <option value={5}>5 mins</option>
              <option value={15}>15 mins</option>
              <option value={30}>30 mins</option>
              <option value={-1}>Never</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() => lock('manual')}
            className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium hover:bg-[var(--surface-2)] tactile-press"
          >
            Lock Vault Now
          </button>
        </div>
      )}
    </div>
  );
}
