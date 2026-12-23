export interface LifeLogEventMap {
  'vault:unlocked': { vaultId: string };
  'vault:locked': { reason: 'manual' | 'timeout' | 'background' };
  'data:mutated': { storeName: string; entityId: string; action: 'upsert' | 'delete' | 'bulk' };

  'task:created': { taskId: `tsk_${string}` };
  'task:updated': { taskId: `tsk_${string}`; changedFields: string[] };
  'task:completed': { taskId: `tsk_${string}`; completedAt: number };
  'task:deleted': { taskId: `tsk_${string}`; originalTitle: string };
  'project:deleted': {
    projectId: `prj_${string}`;
    originalName: string;
    strategy: 'move_to_inbox' | 'trash_tasks';
  };

  'habit:logged': { habitId: `hab_${string}`; dateKey: string; status: string };
  'habit:start_focus_requested': { habitId: `hab_${string}`; targetMinutes: number };

  'focus:started': { sessionId: `foc_${string}`; mode: string };
  'focus:paused': { sessionId: `foc_${string}`; startedAt: number };
  'focus:resumed': { sessionId: `foc_${string}` };
  'focus:completed': {
    sessionId: `foc_${string}`;
    linkedTaskId: `tsk_${string}` | null;
    linkedHabitId: `hab_${string}` | null;
    netWorkSec: number;
    dateKey: string;
  };

  'calendar:block_moved': { taskId: `tsk_${string}`; scheduledStart: number; scheduledEnd: number };
  'reminders:resync_needed': { reason: string };

  'note:saved': { noteId: `not_${string}`; contentMd: string };
  'note:deleted': { noteId: `not_${string}` };
  'links:updated': { sourceId: string };

  'review:daily_submitted': { reviewId: `rev_${string}`; dateKey: string };
  'review:weekly_submitted': { reviewId: `rev_${string}`; periodKey: string };
  'review:monthly_submitted': { reviewId: `rev_${string}`; periodKey: string };

  'nav:jump_to_entity': {
    entityType: 'task' | 'note' | 'habit' | 'project' | 'calendar' | 'focus';
    entityId: string;
    openInSplitPane?: boolean;
  };
}

export type EventHandler<K extends keyof LifeLogEventMap> = (payload: LifeLogEventMap[K]) => void;

type HandlerMap = {
  [K in keyof LifeLogEventMap]?: Set<EventHandler<K>>;
};

export function createEventBus() {
  const listeners: HandlerMap = {};

  function on<K extends keyof LifeLogEventMap>(event: K, handler: EventHandler<K>): () => void {
    let set = listeners[event] as Set<EventHandler<K>> | undefined;
    if (!set) {
      set = new Set();
      (listeners as Record<string, Set<EventHandler<K>>>)[event] = set;
    }
    set.add(handler);
    return () => off(event, handler);
  }

  function off<K extends keyof LifeLogEventMap>(event: K, handler: EventHandler<K>): void {
    const set = listeners[event] as Set<EventHandler<K>> | undefined;
    set?.delete(handler);
  }

  function emit<K extends keyof LifeLogEventMap>(event: K, payload: LifeLogEventMap[K]): void {
    const set = listeners[event] as Set<EventHandler<K>> | undefined;
    if (!set) return;
    for (const handler of [...set]) {
      handler(payload);
    }
  }

  function clearAll(): void {
    for (const key of Object.keys(listeners) as (keyof LifeLogEventMap)[]) {
      listeners[key]?.clear();
    }
  }

  return { on, off, emit, clearAll };
}

export const eventBus = createEventBus();
