import { describe, expect, it, vi } from 'vitest';
import { whenIdle } from './when-idle';

describe('whenIdle', () => {
  it('uses requestIdleCallback, with a timeout, when the browser has it', () => {
    const requestIdleCallback = vi.fn((cb: () => void) => cb());
    const task = vi.fn();
    whenIdle(task, { requestIdleCallback, setTimeout: vi.fn() } as unknown as Window);
    expect(requestIdleCallback).toHaveBeenCalledWith(expect.any(Function), { timeout: 3000 });
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('falls back to a macrotask without it', () => {
    const setTimeout = vi.fn((cb: () => void) => cb());
    const task = vi.fn();
    whenIdle(task, { setTimeout } as unknown as Window);
    expect(setTimeout).toHaveBeenCalledWith(task, 1);
    expect(task).toHaveBeenCalledTimes(1);
  });

  it('does nothing without a window (server)', () => {
    const task = vi.fn();
    whenIdle(task, null);
    expect(task).not.toHaveBeenCalled();
  });
});
