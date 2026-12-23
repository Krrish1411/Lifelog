import type { ShortcutBinding } from '../db/types';
import { normalizeKeyEvent, resolveEffectiveShortcuts } from './shortcuts';

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as HTMLElement;
  const tag = el.tagName?.toUpperCase();
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || Boolean(el.isContentEditable);
}

export function installShortcutListener(params: {
  getBindings: () => ShortcutBinding[];
  onAction: (actionId: string) => void;
}): () => void {
  const handler = (e: KeyboardEvent) => {
    const combo = normalizeKeyEvent(e);
    if (!combo) return;

    const editable = isEditableTarget(e.target);
    if (editable && combo !== 'Mod+K' && combo !== 'Escape') {
      return;
    }

    // Also allow bare '?' outside inputs to open the cheat sheet
    if (!editable && e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      params.onAction('shortcuts.cheatsheet');
      return;
    }

    const effective = resolveEffectiveShortcuts(params.getBindings());
    const match = effective.find((b) => b.keys && b.keys.toLowerCase() === combo.toLowerCase());
    if (!match) return;

    // Avoid overriding Undo/Redo while editing text
    if (editable && (match.actionId === 'global.undo' || match.actionId === 'global.redo')) {
      return;
    }
    e.preventDefault();
    params.onAction(match.actionId);
  };

  window.addEventListener('keydown', handler);
  return () => window.removeEventListener('keydown', handler);
}
