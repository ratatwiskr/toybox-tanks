import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { CHASSIS, DEFAULT_LOADOUT, STRIKER } from '../../src/sim/chassis';

describe('chassis table', () => {
  it('keeps Striker values identical to the legacy CONFIG player values', () => {
    expect(STRIKER.id).toBe('striker');
    expect(STRIKER.speed).toBe(CONFIG.playerSpeed);
    expect(STRIKER.shellSpeed).toBe(CONFIG.shellSpeed);
    expect(STRIKER.firingCooldown).toBe(CONFIG.firingCooldown);
    expect(STRIKER.magazineSize).toBe(CONFIG.magazineSize);
    expect(STRIKER.shellRechargeTime).toBe(CONFIG.shellRechargeTime);
  });

  it('defaults both loadout slots to Striker', () => {
    expect(DEFAULT_LOADOUT).toEqual(['striker', 'striker']);
    expect(CHASSIS.striker).toBe(STRIKER);
  });
});
