import { describe, expect, it } from 'vitest';

import { DEFAULT_LOADOUT, parseLoadout } from '../../src/sim/chassis';

describe('parseLoadout', () => {
  it('returns default when param is missing or empty', () => {
    expect(parseLoadout(null)).toEqual(DEFAULT_LOADOUT);
    expect(parseLoadout('')).toEqual(DEFAULT_LOADOUT);
  });

  it('parses valid chassis ids by slot', () => {
    expect(parseLoadout('striker,mortar')).toEqual(['striker', 'mortar']);
    expect(parseLoadout('mortar,striker')).toEqual(['mortar', 'striker']);
    expect(parseLoadout('mortar,mortar')).toEqual(['mortar', 'mortar']);
    expect(parseLoadout('bulwark,striker')).toEqual(['bulwark', 'striker']);
    expect(parseLoadout('bulwark,bulwark')).toEqual(['bulwark', 'bulwark']);
  });

  it('ignores invalid entries and falls back per slot', () => {
    expect(parseLoadout('tank,mortar')).toEqual(['striker', 'mortar']);
    expect(parseLoadout('mortar,bogus')).toEqual(['mortar', 'striker']);
    expect(parseLoadout('nope,wat')).toEqual(DEFAULT_LOADOUT);
  });

  it('accepts a single value for P1 and keeps P2 default', () => {
    expect(parseLoadout('mortar')).toEqual(['mortar', 'striker']);
    expect(parseLoadout('bulwark')).toEqual(['bulwark', 'striker']);
  });

  it('is case-insensitive and trims whitespace', () => {
    expect(parseLoadout(' Mortar , STRIKER ')).toEqual(['mortar', 'striker']);
  });
});
