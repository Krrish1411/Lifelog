import { useState } from 'react';
import { Check, Eye, EyeOff, Shield, Sparkles } from 'lucide-react';
import { AppLogo } from '../../components/ui/AppLogo';
import { ALL_THEMES } from '../../ui/themes/themeRegistry';
import { ACCENT_PRESETS } from '../../ui/accents/accentEngine';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useVaultStore } from '../../stores/useVaultStore';
import { loadSampleWorkspace } from '../../core/demo/sampleWorkspaceService';

function getPasswordStrength(pw: string): { score: number; label: string } {
  if (!pw) return { score: 0, label: 'Enter at least 6 characters' };
  let score = 0;
  if (pw.length >= 6) score += 1;
  if (pw.length >= 10) score += 1;
  if (/[A-Z]/.test(pw) && /[0-9]/.test(pw)) score += 1;
  if (/[^A-Za-z0-9]/.test(pw) || pw.length >= 14) score += 1;
  const labels = ['Too short', 'Fair', 'Good', 'Strong', 'Very strong'];
  return { score, label: labels[score] ?? 'Fair' };
}

export function OnboardingWizard() {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [usePassword, setUsePassword] = useState(true);
  const [includeRecovery, setIncludeRecovery] = useState(true);
  const [loadSample, setLoadSample] = useState(false);
  const [busy, setBusy] = useState(false);

  const settings = useSettingsStore((s) => s.settings);
  const setAppMode = useSettingsStore((s) => s.setAppMode);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const createWithPassword = useVaultStore((s) => s.createVaultWithPassword);
  const createWithoutPassword = useVaultStore((s) => s.createVaultWithoutPassword);
  const pendingRecoveryPhrase = useVaultStore((s) => s.pendingRecoveryPhrase);
  const acknowledgeRecovery = useVaultStore((s) => s.acknowledgeRecoveryPhrase);

  const strength = getPasswordStrength(password);

  const handleFinish = async () => {
    setBusy(true);
    try {
      if (usePassword && password.length >= 6) {
        await createWithPassword(password, includeRecovery);
      } else {
        await createWithoutPassword();
      }
      if (loadSample) {
        const dek = useVaultStore.getState().dek;
        if (dek) await loadSampleWorkspace(dek);
      }
    } finally {
      setBusy(false);
    }
  };

  if (pendingRecoveryPhrase) {
    return (
      <main className="min-h-screen flex items-center justify-center p-4 bg-[var(--canvas)] hero-ambient text-[var(--ink-primary)]">
        <div className="surface-card animate-modal-enter w-full max-w-lg rounded-[var(--radius-modal)] shadow-[var(--shadow-modal)] p-6 sm:p-7 space-y-5">
          <AppLogo size="lg" />
          <div className="space-y-1">
            <h1 className="text-xl font-semibold tracking-tight">Save Your 24-Word Recovery Key</h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              Store this offline. It can unlock your encrypted vault if you forget your password.
            </p>
          </div>
          <div className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-4 font-mono text-sm leading-relaxed select-all">
            {pendingRecoveryPhrase}
          </div>
          <button
            type="button"
            onClick={acknowledgeRecovery}
            className="w-full rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] py-2.5 text-sm font-semibold tactile-press"
          >
            I Saved It — Enter LifeLog OS
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-[var(--canvas)] hero-ambient text-[var(--ink-primary)]">
      <div className="surface-card animate-modal-enter w-full max-w-2xl rounded-[var(--radius-modal)] shadow-[var(--shadow-modal)] p-6 sm:p-7 space-y-6">
        <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap">
          <div className="space-y-2">
            <AppLogo size="lg" />
            <div>
              <h1 className="text-xl font-semibold tracking-tight">Welcome to LifeLog OS</h1>
              <p className="text-xs text-[var(--ink-muted)] mt-0.5">
                Step {step} of 3 · 100% local &amp; encrypted
              </p>
            </div>
          </div>
          <div className="flex gap-1.5 pt-1">
            {[1, 2, 3].map((n) => (
              <span
                key={n}
                className={`h-1.5 w-8 rounded-full transition-colors ${
                  n <= step ? 'bg-[var(--accent)]' : 'bg-[var(--surface-2)]'
                }`}
              />
            ))}
          </div>
        </div>

        {step === 1 && (
          <div className="space-y-4">
            <p className="text-sm text-[var(--ink-secondary)]">Choose your starting workspace mode:</p>
            <div className="grid sm:grid-cols-2 gap-3">
              {(['essentials', 'pro'] as const).map((mode) => {
                const active = settings.appMode === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => void setAppMode(mode)}
                    className={`text-left rounded-[var(--radius-card)] border p-4 space-y-1.5 transition-all tactile-press ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-[var(--shadow-xs)]'
                        : 'border-[var(--border-subtle)] bg-[var(--surface-1)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-2)]'
                    }`}
                  >
                    <div className="flex items-center justify-between font-semibold text-sm">
                      <span className="capitalize flex items-center gap-1.5">
                        {mode === 'pro' ? <Sparkles className="w-4 h-4 text-[var(--accent)]" /> : <Check className="w-4 h-4 text-[var(--accent)]" />}
                        {mode}
                      </span>
                      {active && <span className="text-xs text-[var(--accent)]">Selected</span>}
                    </div>
                    <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                      {mode === 'essentials'
                        ? 'Tasks, Focus, Notes & Daily Review — calm and focused.'
                        : 'All 8 OS modules, Habits, Calendar, LifeLog, Reports & power views.'}
                    </p>
                  </button>
                );
              })}
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-5 py-2.5 text-sm font-semibold tactile-press"
              >
                Next
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Shield className="w-4 h-4 text-[var(--accent)]" />
              <span>Vault Protection</span>
            </div>
            <label className="flex items-center gap-2.5 text-sm cursor-pointer">
              <input
                type="checkbox"
                checked={usePassword}
                onChange={(e) => setUsePassword(e.target.checked)}
                className="accent-[var(--accent)] w-4 h-4"
              />
              <span>Protect vault with a master password (AES-256-GCM)</span>
            </label>
            {usePassword ? (
              <div className="space-y-3">
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create password (min 6 characters)"
                    className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] pl-3.5 pr-10 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-[8px] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <div className="space-y-1.5">
                  <div className="grid grid-cols-4 gap-1.5">
                    {[1, 2, 3, 4].map((seg) => {
                      const active = strength.score >= seg;
                      const barColor =
                        strength.score <= 1
                          ? 'bg-[var(--status-danger)]'
                          : strength.score === 2
                            ? 'bg-[var(--status-warning)]'
                            : 'bg-[var(--status-success)]';
                      return (
                        <span
                          key={seg}
                          className={`h-1.5 rounded-full transition-colors ${
                            active ? barColor : 'bg-[var(--surface-2)]'
                          }`}
                        />
                      );
                    })}
                  </div>
                  <p className="text-[11px] text-[var(--ink-muted)]">{strength.label}</p>
                </div>
                <label className="flex items-center gap-2.5 text-xs text-[var(--ink-secondary)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={includeRecovery}
                    onChange={(e) => setIncludeRecovery(e.target.checked)}
                    className="accent-[var(--accent)] w-4 h-4"
                  />
                  <span>Generate optional 24-word local recovery phrase</span>
                </label>
              </div>
            ) : (
              <p className="text-xs text-[var(--ink-secondary)] leading-relaxed">
                Vault key will be stored locally via device keyring fallback. You can add a password anytime in Settings.
              </p>
            )}
            <div className="flex justify-between pt-1">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium hover:bg-[var(--surface-2)] tactile-press"
              >
                Back
              </button>
              <button
                type="button"
                disabled={usePassword && password.length < 6}
                onClick={() => setStep(3)}
                className="rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-5 py-2.5 text-sm font-semibold disabled:opacity-40 tactile-press"
              >
                Next
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-5">
            <div>
              <p className="text-sm font-semibold mb-2.5">Pick your theme (live preview)</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {ALL_THEMES.map((t) => {
                  const active = settings.visualTheme === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => void updateSettings({ visualTheme: t.id })}
                      className={`text-left rounded-[var(--radius-card)] border p-3 space-y-2 transition-all tactile-press ${
                        active ? 'border-[var(--accent)] ring-2 ring-[var(--focus-ring)]' : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <div
                        className="h-10 rounded-[10px] border border-black/10 flex items-center px-2.5 gap-2"
                        style={{ backgroundColor: t.previewBg }}
                      >
                        <span className="h-5 w-10 rounded border border-black/10" style={{ backgroundColor: t.previewCard }} />
                        <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: t.previewInk }} />
                      </div>
                      <div>
                        <div className="text-xs font-semibold">{t.name}</div>
                        <div className="text-[11px] text-[var(--ink-muted)]">{t.tagline}</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-[var(--ink-secondary)] mb-2">Accent color</p>
              <div className="flex flex-wrap gap-2">
                {ACCENT_PRESETS.map((preset) => (
                  <button
                    key={preset.hex}
                    type="button"
                    aria-label={preset.name}
                    onClick={() => void updateSettings({ accentHex: preset.hex })}
                    className={`w-7 h-7 rounded-full border-2 transition-transform tactile-press ${
                      settings.accentHex.toLowerCase() === preset.hex.toLowerCase()
                        ? 'border-[var(--ink-primary)] scale-110'
                        : 'border-transparent'
                    }`}
                    style={{ backgroundColor: preset.hex }}
                  />
                ))}
              </div>
            </div>

            <label className="flex items-start gap-2.5 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3 text-xs cursor-pointer">
              <input
                type="checkbox"
                checked={loadSample}
                onChange={(e) => setLoadSample(e.target.checked)}
                className="w-4 h-4 mt-0.5 accent-[var(--accent)] shrink-0"
              />
              <span>
                <strong className="block text-[var(--ink-primary)]">Load Sample Workspace</strong>
                <span className="text-[var(--ink-muted)]">Pre-fill 14 days of realistic Tasks, Habits, Focus sessions, Notes &amp; Reviews. Removable anytime in 1 click.</span>
              </span>
            </label>

            <div className="flex justify-between">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium hover:bg-[var(--surface-2)] tactile-press"
              >
                Back
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleFinish()}
                className="rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-5 py-2.5 text-sm font-semibold disabled:opacity-50 tactile-press"
              >
                {busy ? 'Creating Vault...' : 'Start Using LifeLog OS'}
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
