import { describe, expect, it } from 'vitest';

import {
  compactLayout,
  holdFireUiState,
  portraitHintVisible,
  thumbTransform,
  touchHelperText,
} from '../../src/input/mobile';

describe('thumbTransform', () => {
  it('returns a balanced translate transform for an in-range drag', () => {
    const transform = thumbTransform(12, 8, 56);

    expect(transform).toBe('translate(calc(-50% + 12px), calc(-50% + 8px))');
    expect(transform.endsWith('))')).toBe(true);
    expect((transform.match(/\(/g) ?? []).length).toBe((transform.match(/\)/g) ?? []).length);
  });

  it('clamps a drag beyond the stick radius without losing parentheses', () => {
    const transform = thumbTransform(100, 0, 50);

    expect(transform).toBe('translate(calc(-50% + 50px), calc(-50% + 0px))');
    expect(transform.endsWith('))')).toBe(true);
    expect((transform.match(/\(/g) ?? []).length).toBe((transform.match(/\)/g) ?? []).length);
  });

  it('keeps balanced parentheses for negative drag coordinates', () => {
    const transform = thumbTransform(-10, -4, 56);

    expect(transform.endsWith('))')).toBe(true);
    expect((transform.match(/\(/g) ?? []).length).toBe((transform.match(/\)/g) ?? []).length);
  });
});

describe('touchHelperText', () => {
  it('has no helper outside co-op', () => {
    expect(touchHelperText('solo', true)).toBe('');
    expect(touchHelperText('solo', false)).toBe('');
  });

  it('shows the co-op controller assignment for both touch states', () => {
    const touch = touchHelperText('coop', true);
    const pads = touchHelperText('coop', false);

    expect(touch).toBe('P1: Touch · P2: Gamepad 1');
    expect(pads).toBe('P1: Gamepad 1 · P2: Gamepad 2');
    expect(touch).not.toBe(pads);
  });
});

describe('holdFireUiState', () => {
  it('keeps the distance row visible only while optional hold-fire is on', () => {
    expect(holdFireUiState('striker', true)).toEqual({
      checked: true,
      toggleDisabled: false,
      distanceHidden: false,
      distanceDisabled: false,
    });
    expect(holdFireUiState('striker', false)).toEqual({
      checked: false,
      toggleDisabled: false,
      distanceHidden: true,
      distanceDisabled: true,
    });
  });

  it('keeps the optional hold-fire setting for Decoy like other non-Mortar chassis', () => {
    expect(holdFireUiState('decoy', true)).toEqual({
      checked: true,
      toggleDisabled: false,
      distanceHidden: false,
      distanceDisabled: false,
    });
    expect(holdFireUiState('decoy', false)).toEqual({
      checked: false,
      toggleDisabled: false,
      distanceHidden: true,
      distanceDisabled: true,
    });
  });

  it('forces hold-fire on and hides the distance row for Mortar', () => {
    expect(holdFireUiState('mortar', true)).toEqual({
      checked: true,
      toggleDisabled: true,
      distanceHidden: true,
      distanceDisabled: true,
    });
    expect(holdFireUiState('mortar', false)).toEqual({
      checked: true,
      toggleDisabled: true,
      distanceHidden: true,
      distanceDisabled: true,
    });
  });
});

describe('portraitHintVisible', () => {
  it('shows only for touch users in portrait until dismissed', () => {
    expect(portraitHintVisible(false, true, false)).toBe(true);
    expect(portraitHintVisible(true, true, false)).toBe(false);
    expect(portraitHintVisible(false, false, false)).toBe(false);
    expect(portraitHintVisible(false, true, true)).toBe(false);
  });
});

describe('compactLayout', () => {
  it('depends on touch capability and the touch toggle, not fullscreen state', () => {
    expect(compactLayout(false, false)).toBe(false);
    expect(compactLayout(true, false)).toBe(true);
    expect(compactLayout(false, true)).toBe(true);
    expect(compactLayout(true, true)).toBe(true);
  });
});
