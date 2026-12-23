import { describe, it, expect, vi } from 'vitest';
import { createEventBus } from '../eventBus';

describe('eventBus', () => {
  it('delivers typed payloads and cleans up unsubscribed listeners', () => {
    const bus = createEventBus();
    const handler = vi.fn();
    const unsub = bus.on('task:created', handler);

    bus.emit('task:created', { taskId: 'tsk_abc123' });
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({ taskId: 'tsk_abc123' });

    unsub();
    bus.emit('task:created', { taskId: 'tsk_def456' });
    expect(handler).toHaveBeenCalledTimes(1);
  });

  it('supports off() and clearAll()', () => {
    const bus = createEventBus();
    const h1 = vi.fn();
    const h2 = vi.fn();
    bus.on('vault:unlocked', h1);
    bus.on('vault:locked', h2);

    bus.off('vault:unlocked', h1);
    bus.emit('vault:unlocked', { vaultId: 'v1' });
    expect(h1).not.toHaveBeenCalled();

    bus.clearAll();
    bus.emit('vault:locked', { reason: 'manual' });
    expect(h2).not.toHaveBeenCalled();
  });
});
