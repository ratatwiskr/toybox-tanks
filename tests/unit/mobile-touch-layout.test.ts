import { describe, expect, it } from 'vitest';

import { computeTouchGutter, safeAreaInset } from '../../src/input/mobile';

describe('computeTouchGutter', () => {
  it('uses available width after safe-area insets when deciding gutter mode', () => {
    // 932x430 with no insets: free = floor((932 - (430-12)*16/9)/2)-6 = floor((932-743.11)/2)-6 = 88
    expect(computeTouchGutter(932, 430, 0, 0)).toBe(88);

    // Same viewport but 44px insets on both sides (landscape phone notch/home indicator).
    // Available width shrinks by 88px total, so gutter should disappear.
    expect(computeTouchGutter(932, 430, 44, 44)).toBe(0);
  });

  it('keeps the existing threshold and cap', () => {
    expect(computeTouchGutter(900, 440, 0, 0)).toBe(0); // free < 72
    expect(computeTouchGutter(920, 440, 0, 0)).toBe(73); // just above min
    expect(computeTouchGutter(1280, 440, 0, 0)).toBe(120); // capped
  });

  it('treats app base padding as no safe-area inset', () => {
    // #app padding is max(6px, env(safe-area-inset-*)).
    expect(safeAreaInset(6)).toBe(0);
    expect(safeAreaInset(0)).toBe(0);
    expect(safeAreaInset(44)).toBe(44);
    expect(safeAreaInset(47)).toBe(47);
  });
});
