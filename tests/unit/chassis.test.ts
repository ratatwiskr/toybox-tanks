import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import {
  BULWARK,
  BULWARK_BUMPER,
  CHASSIS,
  CHASSIS_ORDER,
  DEFAULT_LOADOUT,
  isChassisId,
  STRIKER,
} from '../../src/sim/chassis';

describe('chassis table', () => {
  it('keeps Striker values identical to the legacy CONFIG player values', () => {
    expect(STRIKER.id).toBe('striker');
    expect(STRIKER.speed).toBe(CONFIG.playerSpeed);
    expect(STRIKER.shellSpeed).toBe(CONFIG.shellSpeed);
    expect(STRIKER.firingCooldown).toBe(CONFIG.firingCooldown);
    expect(STRIKER.magazineSize).toBe(CONFIG.magazineSize);
    expect(STRIKER.shellRechargeTime).toBe(CONFIG.shellRechargeTime);
    expect(STRIKER.mineStock).toBe(1);
  });

  it('defaults both loadout slots to Striker', () => {
    expect(DEFAULT_LOADOUT).toEqual(['striker', 'striker']);
    expect(CHASSIS.striker).toBe(STRIKER);
  });

  it('defines Bulwark with Striker fire stats, 100 speed, no mines and zero wall bounces', () => {
    expect(BULWARK.id).toBe('bulwark');
    expect(BULWARK.speed).toBe(100);
    expect(BULWARK.shellSpeed).toBe(STRIKER.shellSpeed);
    expect(BULWARK.firingCooldown).toBe(STRIKER.firingCooldown);
    expect(BULWARK.magazineSize).toBe(STRIKER.magazineSize);
    expect(BULWARK.shellRechargeTime).toBe(STRIKER.shellRechargeTime);
    expect(BULWARK.mineStock).toBe(0);
    expect(BULWARK.wallBounces).toBe(0);
    expect(STRIKER.wallBounces).toBe(1);
    expect(CHASSIS.bulwark).toBe(BULWARK);
    expect(BULWARK_BUMPER).toEqual({ arc: Math.PI / 2, cooldown: 3.5 });
  });

  it('lists chassis in card/column order and recognizes every id', () => {
    expect(CHASSIS_ORDER).toEqual(['striker', 'mortar', 'bulwark']);
    expect(isChassisId('bulwark')).toBe(true);
    expect(isChassisId('striker')).toBe(true);
    expect(isChassisId('mortar')).toBe(true);
    expect(isChassisId('tank')).toBe(false);
  });
});
