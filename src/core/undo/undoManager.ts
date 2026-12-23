export interface UndoCommand {
  label: string;
  undo: () => Promise<void> | void;
  redo: () => Promise<void> | void;
}

const MAX_UNDO_ENTRIES = 30;

export function createUndoManager(maxEntries = MAX_UNDO_ENTRIES) {
  let undoStack: UndoCommand[] = [];
  let redoStack: UndoCommand[] = [];
  const listeners = new Set<() => void>();

  const notify = () => {
    for (const fn of listeners) fn();
  };

  return {
    push(cmd: UndoCommand) {
      undoStack = [...undoStack.slice(-(maxEntries - 1)), cmd];
      redoStack = [];
      notify();
    },
    canUndo() {
      return undoStack.length > 0;
    },
    canRedo() {
      return redoStack.length > 0;
    },
    getUndoLabel() {
      return undoStack[undoStack.length - 1]?.label ?? null;
    },
    getRedoLabel() {
      return redoStack[redoStack.length - 1]?.label ?? null;
    },
    async undo() {
      const cmd = undoStack.pop();
      if (!cmd) return false;
      redoStack.push(cmd);
      notify();
      await cmd.undo();
      return true;
    },
    async redo() {
      const cmd = redoStack.pop();
      if (!cmd) return false;
      undoStack.push(cmd);
      notify();
      await cmd.redo();
      return true;
    },
    clear() {
      undoStack = [];
      redoStack = [];
      notify();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    installKeyboardListener(): () => void {
      const handler = (e: KeyboardEvent) => {
        const target = e.target as HTMLElement | null;
        if (
          target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
        ) {
          return;
        }
        const mod = e.metaKey || e.ctrlKey;
        if (!mod || e.key.toLowerCase() !== 'z') return;
        e.preventDefault();
        if (e.shiftKey) {
          void this.redo();
        } else {
          void this.undo();
        }
      };
      window.addEventListener('keydown', handler);
      return () => window.removeEventListener('keydown', handler);
    },
  };
}

export const undoManager = createUndoManager();
