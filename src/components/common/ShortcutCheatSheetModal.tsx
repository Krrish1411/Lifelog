import { Keyboard, X } from 'lucide-react';
import { DEFAULT_SHORTCUTS, resolveEffectiveShortcuts } from '../../core/config/shortcuts';
import { useSettingsStore } from '../../stores/useSettingsStore';

interface ShortcutCheatSheetModalProps {
  open: boolean;
  onClose: () => void;
}

export function ShortcutCheatSheetModal({ open, onClose }: ShortcutCheatSheetModalProps) {
  const saved = useSettingsStore((s) => s.settings.shortcuts);
  if (!open) return null;

  const effective = resolveEffectiveShortcuts(saved);
  const categories = Array.from(new Set(DEFAULT_SHORTCUTS.map((d) => d.category)));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4" onClick={onClose}>
      <div
        className="w-full max-w-xl max-h-[96%] overflow-y-auto rounded-[var(--radius-modal)] border border-[var(--border-subtle)] glass-chrome shadow-[var(--shadow-modal)] animate-modal-enter p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-[var(--accent)]" />
            <span>Keyboard Shortcuts</span>
          </h2>
          <button type="button" aria-label="Close shortcuts cheat sheet" onClick={onClose} className="p-1.5 text-[var(--ink-muted)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-4">
          {categories.map((cat) => (
            <div key={cat} className="space-y-1.5">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">{cat}</div>
              <div className="grid sm:grid-cols-2 gap-1.5">
                {DEFAULT_SHORTCUTS.filter((d) => d.category === cat).map((def) => {
                  const bind = effective.find((b) => b.actionId === def.actionId);
                  return (
                    <div key={def.actionId} className="flex items-center justify-between gap-2 rounded-[var(--radius-input)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-3 py-2 text-xs">
                      <span className="truncate text-[var(--ink-primary)]">{def.label}</span>
                      <kbd className="font-mono text-[11px] rounded border border-[var(--border-subtle)] bg-[var(--surface-1)] px-1.5 py-0.5 shrink-0">
                        {bind?.keys || '—'}
                      </kbd>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-[var(--ink-muted)]">Tip: Press <kbd className="font-mono">?</kbd> or <kbd className="font-mono">Mod+/</kbd> anytime to open this sheet. Customize keys in Settings → Shortcuts.</p>
      </div>
    </div>
  );
}
