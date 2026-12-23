import { describe, expect, it } from 'vitest';

import { stepRoomSelection, visibleRowCount } from '../../src/presentation/level-list';

describe('visibleRowCount', () => {
  it('counts fixed-height rows and gaps that fit in the list viewport', () => {
    expect(visibleRowCount(240, 40, 6)).toBe(5);
    expect(visibleRowCount(100, 40, 6)).toBe(2);
    expect(visibleRowCount(40, 40, 6)).toBe(1);
  });

  it('never returns zero or negative counts and tolerates bad input', () => {
    expect(visibleRowCount(0, 40, 6)).toBe(1);
    expect(visibleRowCount(-5, 0, -1)).toBe(1);
    expect(visibleRowCount(Number.NaN, 40, 6)).toBe(1);
    expect(visibleRowCount(200, Number.NaN, 6)).toBe(1);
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
