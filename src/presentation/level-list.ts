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
