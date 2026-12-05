import { describe, expect, it } from 'vitest';

import { listWindow } from '../../src/presentation/level-list';

describe('listWindow', () => {
  it('starts at the top when the first room is selected', () => {
    expect(listWindow(0, 5, 19)).toEqual({ start: 0, rows: 5 });
  });

  it('centers the window on a middle room', () => {
    expect(listWindow(9, 5, 19)).toEqual({ start: 7, rows: 5 });
  });

  it('shifts to the end when the last room is selected', () => {
    expect(listWindow(18, 5, 19)).toEqual({ start: 14, rows: 5 });
  });

  it('caps the window at the total room count', () => {
    expect(listWindow(0, 25, 19)).toEqual({ start: 0, rows: 19 });
  });

  it('still shows one row when only one fits', () => {
    expect(listWindow(0, 1, 19)).toEqual({ start: 0, rows: 1 });
    expect(listWindow(8, 1, 19)).toEqual({ start: 8, rows: 1 });
    expect(listWindow(18, 1, 19)).toEqual({ start: 18, rows: 1 });
  });

  it('never gives a zero or negative row count', () => {
    expect(listWindow(0, 0, 19).rows).toBe(1);
    expect(listWindow(0, -4, 19).rows).toBe(1);
  });

  it('keeps the selected room inside every window', () => {
    for (const total of [1, 2, 5, 19]) {
      for (let selected = 0; selected < total; selected += 1) {
        for (let n = 1; n <= total + 3; n += 1) {
          const window = listWindow(selected, n, total);
          expect(window.rows, `total ${String(total)} n ${String(n)}`).toBeGreaterThanOrEqual(1);
          expect(window.start).toBeGreaterThanOrEqual(0);
          expect(window.start + window.rows).toBeLessThanOrEqual(total);
          expect(selected, `total ${String(total)} n ${String(n)}`).toBeGreaterThanOrEqual(
            window.start,
          );
          expect(selected, `total ${String(total)} n ${String(n)}`).toBeLessThan(
            window.start + window.rows,
          );
        }
      }
    }
  });
});
