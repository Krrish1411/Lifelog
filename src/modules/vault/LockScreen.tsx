import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { AppLogo } from '../../components/ui/AppLogo';
import { useVaultStore } from '../../stores/useVaultStore';

export function LockScreen() {
  const [mode, setMode] = useState<'password' | 'recovery'>('password');
  const [input, setInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);

  const error = useVaultStore((s) => s.error);
  const header = useVaultStore((s) => s.header);
  const unlockWithPassword = useVaultStore((s) => s.unlockWithPassword);
  const unlockWithRecovery = useVaultStore((s) => s.unlockWithRecoveryPhrase);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'password') {
        await unlockWithPassword(input);
      } else {
        await unlockWithRecovery(input);
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-[var(--canvas)] hero-ambient text-[var(--ink-primary)]">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="surface-card animate-modal-enter w-full max-w-sm rounded-[var(--radius-modal)] shadow-[var(--shadow-modal)] p-6 sm:p-7 space-y-5"
      >
        <div className="flex flex-col items-center text-center gap-3">
          <AppLogo size="lg" />
          <div className="space-y-1">
            <h1 className="text-lg font-semibold flex items-center justify-center gap-1.5">
              <Lock className="w-4 h-4 text-[var(--accent)]" />
              <span>Vault Locked</span>
            </h1>
            <p className="text-xs text-[var(--ink-muted)]">
              {mode === 'password'
                ? 'Enter your master password to decrypt locally.'
                : 'Enter your 24-word recovery phrase.'}
            </p>
          </div>
        </div>

        {mode === 'password' ? (
          <div className="relative">
            <input
              type={showPassword ? 'text' : 'password'}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Master password"
              autoFocus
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
        ) : (
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            rows={3}
            placeholder="word1 word2 word3 ..."
            className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3.5 py-2.5 text-sm font-mono outline-none focus:border-[var(--accent)]"
          />
        )}

        {error && <p className="text-xs text-[var(--status-danger)]">{error}</p>}

        <button
          type="submit"
          disabled={busy || input.trim().length === 0}
          className="w-full rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] py-2.5 text-sm font-semibold disabled:opacity-40 tactile-press"
        >
          {busy ? 'Unlocking...' : 'Unlock Vault'}
        </button>

        {header?.recoveryWrappedDek && (
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'password' ? 'recovery' : 'password');
              setInput('');
            }}
            className="w-full text-xs text-[var(--ink-secondary)] hover:underline"
          >
            {mode === 'password' ? 'Use 24-word recovery phrase' : 'Use master password'}
          </button>
        )}
      </form>
    </main>
  );
}
