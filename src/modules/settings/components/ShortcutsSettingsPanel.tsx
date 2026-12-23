import { useEffect, useState } from 'react';
import { Keyboard, RotateCcw } from 'lucide-react';
import {
  applyShortcutBinding,
  DEFAULT_SHORTCUTS,
  findShortcutConflict,
  normalizeKeyEvent,
  resetShortcutBinding,
  resolveEffectiveShortcuts,
} from '../../../core/config/shortcuts';
import { useSettingsStore } from '../../../stores/useSettingsStore';
import { useVaultStore } from '../../../stores/useVaultStore';

export function ShortcutsSettingsPanel() {
  const saved = useSettingsStore((s) => s.settings.shortcuts);
  const updateSettings = useSettingsStore((s) => s.updateSettings);
  const dek = useVaultStore((s) => s.dek);

  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [conflict, setConflict] = useState<{
    actionId: string;
    keys: string;
    existingActionId: string;
  } | null>(null);

  const effective = resolveEffectiveShortcuts(saved);

  useEffect(() => {
    if (!recordingId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setRecordingId(null);
        return;
      }
      const combo = normalizeKeyEvent(e);
      if (!combo) return;
      const existing = findShortcutConflict(effective, recordingId, combo);
      if (existing) {
        setConflict({ actionId: recordingId, keys: combo, existingActionId: existing.actionId });
        setRecordingId(null);
        return;
      }
      const next = applyShortcutBinding(saved, recordingId, combo, false);
      void updateSettings({ shortcuts: next }, dek);
      setRecordingId(null);
      setConflict(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [recordingId, effective, saved, updateSettings, dek]);

  const categories = Array.from(new Set(DEFAULT_SHORTCUTS.map((d) => d.category)));
  const getLabel = (id: string) => DEFAULT_SHORTCUTS.find((d) => d.actionId === id)?.label ?? id;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between flex-wrap gap-2 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] p-4">
        <div>
          <h2 className="text-sm font-semibold flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-[var(--accent)]" />
            <span>Custom Keyboard Shortcuts</span>
          </h2>
          <p className="text-xs text-[var(--ink-muted)] mt-0.5">Click any binding to record a new key combo. Press Escape to cancel.</p>
        </div>
        <button
          type="button"
          onClick={() => void updateSettings({ shortcuts: [] }, dek)}
          className="inline-flex items-center gap-1.5 rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-3 py-1.5 text-xs font-medium min-h-[36px]"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset All Defaults</span>
        </button>
      </div>

      {conflict && (
        <div className="rounded-[var(--radius-card)] border border-[var(--status-warning)]/50 bg-[var(--status-warning)]/10 p-3.5 flex items-center justify-between flex-wrap gap-2 text-xs">
          <span>
            <strong className="font-mono">{conflict.keys}</strong> is already used by{' '}
            <strong>{getLabel(conflict.existingActionId)}</strong>.
          </span>
          <div className="flex gap-2">
            <button type="button" onClick={() => setConflict(null)} className="rounded-[var(--radius-input)] border border-[var(--border-subtle)] px-2.5 py-1">Cancel</button>
            <button
              type="button"
              onClick={() => {
                const next = applyShortcutBinding(saved, conflict.actionId, conflict.keys, true);
                void updateSettings({ shortcuts: next }, dek);
                setConflict(null);
              }}
              className="rounded-[var(--radius-input)] bg-[var(--accent)] text-[var(--accent-ink)] px-3 py-1 font-semibold"
            >
              Replace Existing
            </button>
          </div>
        </div>
      )}

      {categories.map((cat) => (
        <div key={cat} className="rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--surface-1)] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[var(--border-subtle)] text-xs font-semibold text-[var(--ink-secondary)]">
            {cat}
          </div>
          <div className="divide-y divide-[var(--border-subtle)]">
            {DEFAULT_SHORTCUTS.filter((d) => d.category === cat).map((def) => {
              const binding = effective.find((b) => b.actionId === def.actionId);
              const isRecording = recordingId === def.actionId;
              return (
                <div key={def.actionId} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                  <span className="font-medium text-[var(--ink-primary)]">{def.label}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setConflict(null);
                        setRecordingId(isRecording ? null : def.actionId);
                      }}
                      className={`min-w-[100px] rounded-[var(--radius-input)] border px-2.5 py-1.5 font-mono text-[11px] min-h-[34px] ${
                        isRecording
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--surface-2)] text-[var(--ink-primary)]'
                      }`}
                    >
                      {isRecording ? 'Press keys...' : binding?.keys || 'Unbound'}
                    </button>
                    {binding?.isCustom && (
                      <button
                        type="button"
                        aria-label={`Reset ${def.label}`}
                        onClick={() => void updateSettings({ shortcuts: resetShortcutBinding(saved, def.actionId) }, dek)}
                        className="p-1.5 text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
