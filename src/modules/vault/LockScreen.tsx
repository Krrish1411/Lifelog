import { useState, type FormEvent } from 'react';
import { Lock } from 'lucide-react';
import { useVaultStore } from '../../stores/useVaultStore';

export function LockScreen() {
  const [mode, setMode] = useState<'password' | 'recovery'>('password');
  const [input, setInput] = useState('');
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
    <main className="min-h-screen flex items-center justify-center p-4 bg-[var(--canvas)] text-[var(--ink-primary)]">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-sm rounded-[var(--radius-modal)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-6 space-y-4"
      >
        <div className="flex flex-col items-center text-center gap-2">
          <div className="w-11 h-11 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="text-lg font-semibold">Vault Locked</h1>
          <p className="text-xs text-[var(--ink-muted)]">
            {mode === 'password'
              ? 'Enter your master password to decrypt locally.'
              : 'Enter your 24-word recovery phrase.'}
          </p>
        </div>

        {mode === 'password' ? (
          <input
            type="password"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Master password"
            autoFocus
            className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3.5 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
          />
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
          className="w-full rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] py-2.5 text-sm font-medium disabled:opacity-40 tactile-press"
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
