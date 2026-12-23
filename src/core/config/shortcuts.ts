import type { ShortcutBinding } from '../db/types';

export interface ShortcutDefinition {
  actionId: string;
  label: string;
  category: 'Global' | 'Navigation' | 'Focus & Notes';
  defaultKeys: string;
}

export const DEFAULT_SHORTCUTS: ShortcutDefinition[] = [
  { actionId: 'global.command_palette', label: 'Open Command Palette', category: 'Global', defaultKeys: 'Mod+K' },
  { actionId: 'global.quick_capture', label: 'Quick Capture Task', category: 'Global', defaultKeys: 'Mod+Shift+A' },
  { actionId: 'global.privacy_blur', label: 'Toggle Privacy Blur', category: 'Global', defaultKeys: 'Mod+Shift+P' },
  { actionId: 'global.undo', label: 'Undo Last Action', category: 'Global', defaultKeys: 'Mod+Z' },
  { actionId: 'global.redo', label: 'Redo Last Action', category: 'Global', defaultKeys: 'Mod+Shift+Z' },
  { actionId: 'shortcuts.cheatsheet', label: 'Keyboard Shortcuts Cheat Sheet', category: 'Global', defaultKeys: 'Mod+/' },
  { actionId: 'focus.toggle_pause', label: 'Pause / Resume Focus Timer', category: 'Focus & Notes', defaultKeys: 'Alt+Space' },
  { actionId: 'notes.daily_note', label: 'Open Today Daily Note', category: 'Focus & Notes', defaultKeys: 'Mod+Shift+D' },
  { actionId: 'nav.os_1', label: 'Go to Launcher Home', category: 'Navigation', defaultKeys: 'Alt+1' },
  { actionId: 'nav.os_2', label: 'Go to Tasks', category: 'Navigation', defaultKeys: 'Alt+2' },
  { actionId: 'nav.os_3', label: 'Go to Habits', category: 'Navigation', defaultKeys: 'Alt+3' },
  { actionId: 'nav.os_4', label: 'Go to Focus', category: 'Navigation', defaultKeys: 'Alt+4' },
  { actionId: 'nav.os_5', label: 'Go to Calendar', category: 'Navigation', defaultKeys: 'Alt+5' },
  { actionId: 'nav.os_6', label: 'Go to Notes', category: 'Navigation', defaultKeys: 'Alt+6' },
  { actionId: 'nav.os_7', label: 'Go to Review', category: 'Navigation', defaultKeys: 'Alt+7' },
  { actionId: 'nav.os_8', label: 'Go to Reports', category: 'Navigation', defaultKeys: 'Alt+8' },
];

const IGNORED_KEYS = new Set(['Control', 'Meta', 'Shift', 'Alt', 'CapsLock', 'Tab', 'Dead']);

function formatPrimaryKey(key: string): string {
  if (key === ' ') return 'Space';
  if (key.length === 1) return key.toUpperCase();
  if (key === 'Escape') return 'Escape';
  return key;
}

/** Normalizes a KeyboardEvent into a portable combo string using `Mod` for Ctrl/Cmd. */
export function normalizeKeyEvent(e: {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
}): string | null {
  if (IGNORED_KEYS.has(e.key)) return null;
  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Mod');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey && e.key !== '?') parts.push('Shift');
  parts.push(formatPrimaryKey(e.key));
  return parts.join('+');
}

export function resolveEffectiveShortcuts(saved: ShortcutBinding[]): ShortcutBinding[] {
  const customMap = new Map(saved.map((b) => [b.actionId, b]));
  return DEFAULT_SHORTCUTS.map((def) => {
    const custom = customMap.get(def.actionId);
    if (custom && custom.keys) {
      return { actionId: def.actionId, keys: custom.keys, isCustom: custom.keys !== def.defaultKeys };
    }
    return { actionId: def.actionId, keys: def.defaultKeys, isCustom: false };
  });
}

export function findShortcutConflict(
  bindings: ShortcutBinding[],
  actionId: string,
  candidateKeys: string,
): ShortcutBinding | null {
  const norm = candidateKeys.toLowerCase();
  return bindings.find((b) => b.actionId !== actionId && b.keys.toLowerCase() === norm) ?? null;
}

export function applyShortcutBinding(
  saved: ShortcutBinding[],
  actionId: string,
  newKeys: string,
  replaceExisting = false,
): ShortcutBinding[] {
  const effective = resolveEffectiveShortcuts(saved);
  const next = effective.map((b) => {
    if (b.actionId === actionId) {
      const def = DEFAULT_SHORTCUTS.find((d) => d.actionId === actionId);
      return { actionId, keys: newKeys, isCustom: newKeys !== def?.defaultKeys };
    }
    if (replaceExisting && b.keys.toLowerCase() === newKeys.toLowerCase()) {
      return { actionId: b.actionId, keys: '', isCustom: true };
    }
    return b;
  });
  return next.filter((b) => b.isCustom);
}

export function resetShortcutBinding(saved: ShortcutBinding[], actionId: string): ShortcutBinding[] {
  return saved.filter((b) => b.actionId !== actionId);
}
