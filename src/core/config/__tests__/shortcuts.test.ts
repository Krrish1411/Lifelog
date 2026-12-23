import { describe, expect, it } from 'vitest';
import {
  applyShortcutBinding,
  DEFAULT_SHORTCUTS,
  findShortcutConflict,
  normalizeKeyEvent,
  resetShortcutBinding,
  resolveEffectiveShortcuts,
} from '../shortcuts';

describe('custom shortcuts manager', () => {
  it('normalizes Ctrl/Meta modifiers to portable Mod token', () => {
    expect(normalizeKeyEvent({ key: 'k', ctrlKey: true })).toBe('Mod+K');
    expect(normalizeKeyEvent({ key: 'k', metaKey: true })).toBe('Mod+K');
    expect(normalizeKeyEvent({ key: 'a', ctrlKey: true, shiftKey: true })).toBe('Mod+Shift+A');
    expect(normalizeKeyEvent({ key: ' ', altKey: true })).toBe('Alt+Space');
    expect(normalizeKeyEvent({ key: 'Control', ctrlKey: true })).toBeNull();
  });

  it('detects conflicts, replaces existing when confirmed, and resets cleanly', () => {
    const base = resolveEffectiveShortcuts([]);
    expect(base.length).toBe(DEFAULT_SHORTCUTS.length);

    const conflict = findShortcutConflict(base, 'notes.daily_note', 'Mod+K');
    expect(conflict?.actionId).toBe('global.command_palette');

    const replaced = applyShortcutBinding([], 'notes.daily_note', 'Mod+K', true);
    const resolved = resolveEffectiveShortcuts(replaced);
    expect(resolved.find((b) => b.actionId === 'notes.daily_note')?.keys).toBe('Mod+K');
    // Reset single binding
    const afterReset = resetShortcutBinding(replaced, 'notes.daily_note');
    expect(resolveEffectiveShortcuts(afterReset).find((b) => b.actionId === 'notes.daily_note')?.keys).toBe('Mod+Shift+D');
  });
});
