import { useState, type FormEvent } from 'react';
import { Lock, Shield, ShieldOff } from 'lucide-react';
import { HoldToConfirmButton } from '../../components/common/HoldToConfirmButton';
import { useSettingsStore } from '../../stores/useSettingsStore';
import { useUiStore } from '../../stores/useUiStore';
import { useVaultStore } from '../../stores/useVaultStore';

export function SecuritySettingsTab() {
  const settings = useSettingsStore((s) => s.settings);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const header = useVaultStore((s) => s.header);
  const dek = useVaultStore((s) => s.dek);
  const lock = useVaultStore((s) => s.lock);
  const setOrChangePassword = useVaultStore((s) => s.setOrChangePassword);
  const removePassword = useVaultStore((s) => s.removePassword);
  const pushToast = useUiStore((s) => s.pushToast);

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [includeRecovery, setIncludeRecovery] = useState(true);
  const [generatedPhrase, setGeneratedPhrase] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const hasPassword = header?.protectionMode === 'password';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (newPassword.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const phrase = await setOrChangePassword(newPassword, includeRecovery);
      setNewPassword('');
      setConfirmPassword('');
      setGeneratedPhrase(phrase);
      pushToast({ message: hasPassword ? 'Master password updated.' : 'Master password enabled.', tone: 'success' });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to update password.');
    } finally {
      setBusy(false);
    }
  };

  const handleRemove = async () => {
    setBusy(true);
    setFormError(null);
    try {
      await removePassword();
      setGeneratedPhrase(null);
      pushToast({ message: 'Password removed. Vault now uses OS keyring.', tone: 'warning' });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Unable to remove password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <div className="flex items-center gap-2 text-sm font-medium">
            {hasPassword ? <Shield className="w-4 h-4 text-[var(--accent)]" /> : <ShieldOff className="w-4 h-4 text-[var(--ink-muted)]" />}
            <span>Vault Protection</span>
          </div>
          <span className="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-1 text-xs font-medium">
            {hasPassword ? 'Master Password (AES-256)' : 'OS Keyring (No Lock Screen)'}
          </span>
        </div>

        <div className="flex items-center justify-between flex-wrap gap-3 pt-2 border-t border-[var(--border-subtle)]">
          <div>
            <p className="text-sm font-medium">Auto-lock timer</p>
            <p className="text-xs text-[var(--ink-muted)]">
              {hasPassword ? 'Locks your AES-256 vault after inactivity.' : 'Enable a master password to activate auto-lock.'}
            </p>
          </div>
          <select
            disabled={!hasPassword}
            value={settings.autoLockMinutes}
            onChange={(e) => void updateSettings({ autoLockMinutes: Number(e.target.value) as 0 | 1 | 5 | 15 | 30 | -1 }, dek)}
            className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2 text-xs disabled:opacity-50"
          >
            <option value={0}>Immediate</option>
            <option value={1}>1 min</option>
            <option value={5}>5 mins</option>
            <option value={15}>15 mins</option>
            <option value={30}>30 mins</option>
            <option value={-1}>Never</option>
          </select>
        </div>

        {hasPassword && (
          <button
            type="button"
            onClick={() => lock('manual')}
            className="inline-flex items-center gap-2 rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-4 py-2 text-sm font-medium hover:bg-[var(--surface-2)] tactile-press"
          >
            <Lock className="w-4 h-4" />
            <span>Lock Vault Now</span>
          </button>
        )}
      </div>

      <form onSubmit={(e) => void handleSubmit(e)} className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-3">
        <p className="text-sm font-medium">{hasPassword ? 'Change Master Password' : 'Add Master Password'}</p>
        <p className="text-xs text-[var(--ink-muted)]">Re-wraps your vault key in place — encrypted records stay untouched.</p>
        <input
          type="password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          placeholder="New password (min 6 characters)"
          className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
        />
        <input
          type="password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          placeholder="Confirm new password"
          className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
        />
        <label className="flex items-center gap-2.5 text-xs text-[var(--ink-secondary)]">
          <input type="checkbox" checked={includeRecovery} onChange={(e) => setIncludeRecovery(e.target.checked)} className="accent-[var(--accent)]" />
          <span>Generate a new 24-word local recovery phrase</span>
        </label>
        {formError && <p className="text-xs text-[var(--status-danger)]">{formError}</p>}
        <button type="submit" disabled={busy} className="rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-4 py-2 text-sm font-medium disabled:opacity-50 tactile-press">
          {busy ? 'Updating...' : hasPassword ? 'Update Password' : 'Enable Password'}
        </button>
      </form>

      {generatedPhrase && (
        <div className="rounded-[var(--radius-card)] border border-[var(--accent)] bg-[var(--surface-1)] p-5 space-y-2.5">
          <p className="text-sm font-medium">New 24-Word Recovery Key</p>
          <p className="text-xs text-[var(--ink-muted)]">Store this offline. Any previous recovery phrase has been replaced.</p>
          <div className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3 font-mono text-xs leading-relaxed select-all">{generatedPhrase}</div>
          <button type="button" onClick={() => setGeneratedPhrase(null)} className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium tactile-press">
            Dismiss Phrase
          </button>
        </div>
      )}

      {hasPassword && (
        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-3">
          <p className="text-sm font-medium">Remove Master Password</p>
          <p className="text-xs text-[var(--ink-muted)]">Switches this vault back to OS keyring unlock with no lock screen.</p>
          <HoldToConfirmButton label="Hold to Remove Password" onConfirm={() => void handleRemove()} />
        </div>
      )}
    </div>
  );
}
