/** Visible row count for a scrolling list of fixed-height rows with a gap. */
export function visibleRowCount(listHeight: number, rowHeight: number, gap: number): number {
  if (!Number.isFinite(listHeight) || !Number.isFinite(rowHeight) || !Number.isFinite(gap)) {
    return 1;
  }
  const safeRow = Math.max(1, rowHeight);
  const safeGap = Math.max(0, gap);
  return Math.max(1, Math.floor((Math.max(0, listHeight) + safeGap) / (safeRow + safeGap)));
}

export function stepRoomSelection(selected: number, delta: number, total: number): number {
  if (total <= 0) return 0;
  const base = Number.isFinite(selected) ? Math.trunc(selected) : 0;
  const step = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  const current = Math.min(Math.max(base, 0), total - 1);
  return Math.min(Math.max(current + step, 0), total - 1);
}
