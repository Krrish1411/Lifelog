import { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { clearSampleWorkspace, hasSampleWorkspaceData } from '../../core/demo/sampleWorkspaceService';
import { eventBus } from '../../core/events/eventBus';
import { useVaultStore } from '../../stores/useVaultStore';
import { useUiStore } from '../../stores/useUiStore';
import { useTaskStore } from '../../stores/useTaskStore';
import { useHabitStore } from '../../stores/useHabitStore';
import { useFocusStore } from '../../stores/useFocusStore';
import { useCalendarStore } from '../../stores/useCalendarStore';
import { useNoteStore } from '../../stores/useNoteStore';
import { useReviewStore } from '../../stores/useReviewStore';
import { useLifeLogStore } from '../../stores/useLifeLogStore';

async function reloadAllStores(dek: CryptoKey): Promise<void> {
  await Promise.all([
    useTaskStore.getState().hydrate(dek),
    useHabitStore.getState().hydrate(dek),
    useFocusStore.getState().hydrate(dek),
    useCalendarStore.getState().hydrate(dek),
    useNoteStore.getState().hydrate(dek),
    useReviewStore.getState().hydrate(dek),
    useLifeLogStore.getState().hydrate(dek),
  ]);
}

export function SampleDataBanner() {
  const dek = useVaultStore((s) => s.dek);
  const pushToast = useUiStore((s) => s.pushToast);
  const [hasDemo, setHasDemo] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!dek) return;
    let active = true;
    const check = () => {
      void hasSampleWorkspaceData(dek).then((found) => {
        if (active) setHasDemo(found);
      });
    };
    check();
    const unsub = eventBus.on('data:mutated', check);
    return () => {
      active = false;
      unsub();
    };
  }, [dek]);

  if (!dek || !hasDemo || dismissed) return null;

  const handleClear = async () => {
    setBusy(true);
    try {
      const count = await clearSampleWorkspace(dek);
      await reloadAllStores(dek);
      setHasDemo(false);
      pushToast({ message: `Cleared ${count} sample records. Your data is untouched.`, tone: 'info' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-3 pt-2 sm:px-4">
      <div className="flex items-center justify-between gap-2 rounded-[var(--radius-input)] border border-[var(--accent)]/35 bg-[var(--accent-soft)] px-3 py-2 text-xs text-[var(--ink-primary)]">
        <span className="font-medium truncate">Sample Data Active — Explore freely, remove anytime.</span>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleClear()}
            className="inline-flex items-center gap-1 rounded-[var(--radius-input)] border border-[var(--accent)]/40 bg-[var(--surface-1)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)] disabled:opacity-50"
          >
            <Trash2 className="w-3 h-3" />
            <span>{busy ? 'Clearing...' : 'Clear Sample Data'}</span>
          </button>
          <button
            type="button"
            aria-label="Hide sample data banner"
            onClick={() => setDismissed(true)}
            className="p-1 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
