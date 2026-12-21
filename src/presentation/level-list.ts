export interface ListWindow {
  readonly start: number;
  readonly rows: number;
}

/**
 * Visible slice of a fixed-height room list. The list never scrolls, so the
 * window follows the selection and keeps it in view. `n` is the number of rows
 * that fit in the measured list height.
 */
export function listWindow(selected: number, n: number, total: number): ListWindow {
  const rows = Math.max(1, Math.min(n, total));
  const start = Math.max(0, Math.min(total - rows, selected - Math.floor(rows / 2)));
  return { start, rows };
}

export function wheelSelectionStep(deltaY: number): -1 | 0 | 1 {
  if (!Number.isFinite(deltaY) || deltaY === 0) return 0;
  return deltaY > 0 ? 1 : -1;
}

export function stepRoomSelection(selected: number, delta: number, total: number): number {
  if (total <= 0) return 0;
  const base = Number.isFinite(selected) ? Math.trunc(selected) : 0;
  const step = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  const current = Math.min(Math.max(base, 0), total - 1);
  return Math.min(Math.max(current + step, 0), total - 1);
}
