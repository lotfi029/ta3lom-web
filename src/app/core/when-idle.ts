/**
 * Runs `task` once the browser is idle — `requestIdleCallback` (with a timeout, so a busy page
 * still gets it) where it exists, a plain macrotask otherwise (Safari). For work that must never
 * compete with first paint or hydration, like the header's store cart badge (F9).
 */
export function whenIdle(task: () => void, win: Window | null = typeof window === 'undefined' ? null : window): void {
  if (!win) return;
  if (typeof win.requestIdleCallback === 'function') {
    win.requestIdleCallback(() => task(), { timeout: 3000 });
  } else {
    win.setTimeout(task, 1);
  }
}
