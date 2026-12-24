import { useState } from 'react';
import { Lock, Merge, RotateCcw, ShieldAlert, X } from 'lucide-react';
import {
  decryptBackupIfNeeded,
  restoreFullReplace,
  restoreSmartMerge,
  type BackupInspectionResult,
} from '../../../core/backup/restoreEngine';
import { HoldToConfirmButton } from '../../../components/common/HoldToConfirmButton';
import { useVaultStore } from '../../../stores/useVaultStore';
import { useSettingsStore } from '../../../stores/useSettingsStore';
import { useUiStore } from '../../../stores/useUiStore';
import { useTaskStore } from '../../../stores/useTaskStore';
import { useHabitStore } from '../../../stores/useHabitStore';
import { useFocusStore } from '../../../stores/useFocusStore';
import { useCalendarStore } from '../../../stores/useCalendarStore';
import { useNoteStore } from '../../../stores/useNoteStore';
import { useReviewStore } from '../../../stores/useReviewStore';
import { useLifeLogStore } from '../../../stores/useLifeLogStore';

interface BackupRestoreModalProps {
  filename: string;
  inspection: BackupInspectionResult;
  onClose: () => void;
}

async function rehydrateAllStores(dek: CryptoKey): Promise<void> {
  await Promise.all([
    useSettingsStore.getState().loadSettings(dek),
    useTaskStore.getState().hydrate(dek),
    useHabitStore.getState().hydrate(dek),
    useFocusStore.getState().hydrate(dek),
    useCalendarStore.getState().hydrate(dek),
    useNoteStore.getState().hydrate(dek),
    useReviewStore.getState().hydrate(dek),
    useLifeLogStore.getState().hydrate(dek),
  ]);
}

export function BackupRestoreModal({ filename, inspection, onClose }: BackupRestoreModalProps) {
  const dek = useVaultStore((s) => s.dek);
  const settings = useSettingsStore((s) => s.settings);
  const pushToast = useUiStore((s) => s.pushToast);

  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const exportedDate = inspection.exportedAt
    ? new Date(inspection.exportedAt).toLocaleString()
    : 'Unknown date';

  const runRestore = async (mode: 'merge' | 'replace') => {
    if (!dek || !inspection.envelope) return;
    setBusy(true);
    setError(null);
    try {
      const snapshot = await decryptBackupIfNeeded(inspection.envelope, password);
      if (mode === 'merge') {
        const res = await restoreSmartMerge(dek, snapshot, settings);
        await rehydrateAllStores(dek);
        pushToast({
          message: `Smart Merge complete: +${res.summary.added} added, ${res.summary.updated} updated, ${res.summary.skipped} unchanged.`,
          tone: 'success',
        });
      } else {
        const res = await restoreFullReplace(dek, snapshot, settings);
        await rehydrateAllStores(dek);
        pushToast({
          message: `Full Replace complete: ${res.restoredCount} records restored. Safety snapshot saved.`,
          tone: 'success',
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4" onClick={onClose}>
      <div
        className="w-full max-w-lg max-h-[96%] overflow-y-auto rounded-[var(--radius-modal)] border border-[var(--border-subtle)] glass-chrome shadow-[var(--shadow-modal)] animate-modal-enter p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Restore Backup</h2>
            <p className="text-xs text-[var(--ink-muted)] truncate max-w-[340px]">{filename}</p>
          </div>
          <button type="button" aria-label="Close restore modal" onClick={onClose} className="p-1.5 text-[var(--ink-muted)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-3.5 space-y-2 text-xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className="font-medium text-[var(--ink-primary)]">Backup Preview</span>
            <span
              className={`inline-flex items-center gap-1 rounded-[var(--radius-pill)] px-2 py-0.5 text-[11px] font-medium ${
                inspection.encrypted
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'bg-[var(--status-warning)]/15 text-[var(--status-warning)]'
              }`}
            >
              {inspection.encrypted ? <Lock className="w-3 h-3" /> : <ShieldAlert className="w-3 h-3" />}
              {inspection.encrypted ? 'Encrypted (.lifelog)' : 'Unencrypted (.json)'}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-[var(--ink-secondary)]">
            <div>Exported: <span className="text-[var(--ink-primary)]">{exportedDate}</span></div>
            <div>Schema: <span className="text-[var(--ink-primary)]">v{inspection.schemaVersion ?? 1}</span></div>
            <div>Media: <span className="text-[var(--ink-primary)]">{inspection.includesMedia ? 'Included' : 'Excluded'}</span></div>
            <div>
              Records:{' '}
              <span className="text-[var(--ink-primary)] tabular-nums">
                {inspection.totalRecords !== null && inspection.totalRecords !== undefined
                  ? inspection.totalRecords
                  : 'Unlock to inspect'}
              </span>
            </div>
          </div>
          {inspection.collectionCounts && (
            <div className="pt-1 border-t border-[var(--border-subtle)] flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--ink-muted)]">
              {Object.entries(inspection.collectionCounts)
                .filter(([, count]) => count > 0)
                .slice(0, 8)
                .map(([key, count]) => (
                  <span key={key} className="tabular-nums">{key}: {count}</span>
                ))}
            </div>
          )}
        </div>

        {inspection.encrypted && (
          <div className="space-y-1.5">
            <label className="block text-xs font-medium text-[var(--ink-secondary)]">
              Backup Password
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password used when creating this backup"
              className="w-full rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
            />
          </div>
        )}

        {error && (
          <p className="rounded-[var(--radius-input)] border border-[var(--status-danger)]/40 bg-[var(--status-danger)]/10 px-3 py-2 text-xs text-[var(--status-danger)]">
            {error}
          </p>
        )}

        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            disabled={busy || (inspection.encrypted && !password)}
            onClick={() => void runRestore('merge')}
            className="w-full flex items-center justify-center gap-2 rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] py-2.5 text-sm font-semibold disabled:opacity-50 tactile-press min-h-[44px]"
          >
            <Merge className="w-4 h-4" />
            <span>{busy ? 'Restoring...' : 'Smart Merge (Recommended for Cross-Device)'}</span>
          </button>

          <div className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-xs text-[var(--ink-secondary)]">
              <RotateCcw className="w-3.5 h-3.5 text-[var(--status-danger)] shrink-0" />
              <span>Full Replace overwrites local records (a safety backup is saved first).</span>
            </div>
            <HoldToConfirmButton
              label={busy ? 'Please wait...' : 'Hold to Full Replace All Data'}
              onConfirm={() => {
                if (!busy && (!inspection.encrypted || password)) void runRestore('replace');
              }}
              className="w-full min-h-[44px]"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
