import { useCallback, useEffect, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import type { BaseEntity } from '../../core/db/types';
import { getAllEncrypted, hardDelete, putEncrypted, type EncryptedEntityStoreName } from '../../core/db/vaultDb';
import { useVaultStore } from '../../stores/useVaultStore';
import { useTaskStore } from '../../stores/useTaskStore';
import { useHabitStore } from '../../stores/useHabitStore';
import { useCalendarStore } from '../../stores/useCalendarStore';
import { useNoteStore } from '../../stores/useNoteStore';
import { HoldToConfirmButton } from '../../components/common/HoldToConfirmButton';

interface TrashedRow {
  store: EncryptedEntityStoreName;
  entity: BaseEntity & { title?: string; name?: string };
  daysLeft: number;
}

const WATCHED_STORES: { store: EncryptedEntityStoreName; label: string }[] = [
  { store: 'tasks', label: 'Task' },
  { store: 'projects', label: 'Project' },
  { store: 'habits', label: 'Habit' },
  { store: 'notes', label: 'Note' },
  { store: 'calendar_events', label: 'Event' },
];

async function fetchTrashedRows(dek: CryptoKey): Promise<TrashedRow[]> {
  const nowMs = Date.now();
  const collected: TrashedRow[] = [];
  for (const { store } of WATCHED_STORES) {
    const rows = await getAllEncrypted<BaseEntity & { title?: string; name?: string }>(dek, store, true);
    for (const row of rows) {
      if (row.deletedAt !== null) {
        const daysLeft = Math.max(0, 30 - Math.floor((nowMs - row.deletedAt) / 86_400_000));
        collected.push({ store, entity: row, daysLeft });
      }
    }
  }
  collected.sort((a, b) => (b.entity.deletedAt ?? 0) - (a.entity.deletedAt ?? 0));
  return collected;
}

async function restoreTrashedRow(dek: CryptoKey, row: TrashedRow): Promise<void> {
  await putEncrypted(dek, row.store, { ...row.entity, deletedAt: null, updatedAt: Date.now() });
}

export function TrashBinView() {
  const dek = useVaultStore((s) => s.dek);
  const hydrateTasks = useTaskStore((s) => s.hydrate);
  const hydrateHabits = useHabitStore((s) => s.hydrate);
  const hydrateCalendar = useCalendarStore((s) => s.hydrate);
  const hydrateNotes = useNoteStore((s) => s.hydrate);
  const [items, setItems] = useState<TrashedRow[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async (activeDek: CryptoKey) => {
    const next = await fetchTrashedRows(activeDek);
    setItems(next);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!dek) return;
    let cancelled = false;
    void fetchTrashedRows(dek).then((next) => {
      if (!cancelled) {
        setItems(next);
        setLoading(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [dek]);

  const handleRestore = async (row: TrashedRow) => {
    if (!dek) return;
    await restoreTrashedRow(dek, row);
    await hydrateTasks(dek);
    await hydrateHabits(dek);
    await hydrateCalendar(dek);
    await hydrateNotes(dek);
    await reload(dek);
  };

  const handlePermanentDelete = async (row: TrashedRow) => {
    if (!dek) return;
    await hardDelete(row.store, row.entity.id);
    await reload(dek);
  };

  return (
    <div className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-5 space-y-4">
      <div>
        <h2 className="text-sm font-semibold">30-Day Trash Bin</h2>
        <p className="text-xs text-[var(--ink-muted)] mt-0.5">
          Deleted items stay recoverable for 30 days before automatic purge.
        </p>
      </div>

      {loading ? (
        <p className="text-xs text-[var(--ink-muted)]">Loading trash...</p>
      ) : items.length === 0 ? (
        <div className="rounded-[var(--radius-input)] border border-dashed border-[var(--border-subtle)] p-6 text-center text-xs text-[var(--ink-muted)]">
          Trash is empty.
        </div>
      ) : (
        <div className="space-y-2">
          {items.map((row) => {
            const label = row.entity.title ?? row.entity.name ?? row.entity.id;
            const kind = WATCHED_STORES.find((w) => w.store === row.store)?.label ?? row.store;
            return (
              <div
                key={`${row.store}:${row.entity.id}`}
                className="flex items-center justify-between flex-wrap gap-2 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--canvas)] px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-xs font-medium truncate">{label}</p>
                  <p className="text-[11px] text-[var(--ink-muted)] tabular-nums">
                    {kind} • {row.daysLeft}d left
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleRestore(row)}
                    className="inline-flex items-center gap-1 rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--surface-2)]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore</span>
                  </button>
                  <HoldToConfirmButton
                    label="Delete Forever"
                    durationMs={900}
                    onConfirm={() => void handlePermanentDelete(row)}
                    className="!px-2.5 !py-1.5 !text-xs inline-flex items-center gap-1"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {items.length > 0 && (
        <div className="flex items-center gap-1.5 text-[11px] text-[var(--ink-muted)]">
          <Trash2 className="w-3.5 h-3.5" />
          <span>Hold &ldquo;Delete Forever&rdquo; to bypass the 30-day recovery window.</span>
        </div>
      )}
    </div>
  );
}
