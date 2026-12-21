import { describe, expect, it } from 'vitest';

import {
  listWindow,
  stepRoomSelection,
  wheelSelectionStep,
} from '../../src/presentation/level-list';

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

describe('stepRoomSelection', () => {
  it('moves one step at a time and clamps at both ends', () => {
    expect(stepRoomSelection(0, 1, 19)).toBe(1);
    expect(stepRoomSelection(5, -2, 19)).toBe(3);
    expect(stepRoomSelection(5, 0, 19)).toBe(5);
    expect(stepRoomSelection(0, -1, 19)).toBe(0);
    expect(stepRoomSelection(18, 1, 19)).toBe(18);
    expect(stepRoomSelection(5, -99, 19)).toBe(0);
    expect(stepRoomSelection(5, 99, 19)).toBe(18);
  });

  it('handles empty, single-room, and non-finite inputs safely', () => {
    expect(stepRoomSelection(0, 1, 0)).toBe(0);
    expect(stepRoomSelection(0, -1, 1)).toBe(0);
    expect(stepRoomSelection(Number.NaN, 1, 19)).toBe(1);
    expect(stepRoomSelection(5, Number.NaN, 19)).toBe(5);
    expect(stepRoomSelection(5.9, 1.9, 19)).toBe(6);
  });
});

describe('wheelSelectionStep', () => {
  it('turns wheel delta into a bounded single-room step', () => {
    expect(wheelSelectionStep(120)).toBe(1);
    expect(wheelSelectionStep(-120)).toBe(-1);
    expect(wheelSelectionStep(0)).toBe(0);
    expect(wheelSelectionStep(Number.NaN)).toBe(0);
  });
});
