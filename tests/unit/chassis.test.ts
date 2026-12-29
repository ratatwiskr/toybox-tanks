import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import {
  BULWARK,
  BULWARK_BUMPER,
  CHASSIS,
  CHASSIS_ORDER,
  DECOY,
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

  it('defines Decoy as faster than Striker, unarmed, with no turret and a lure', () => {
    expect(DECOY.id).toBe('decoy');
    expect(DECOY.speed).toBeGreaterThan(STRIKER.speed);
    expect(DECOY.magazineSize).toBe(0);
    expect(DECOY.mineStock).toBe(0);
    expect(DECOY.wallBounces).toBe(0);
    expect(DECOY.armed).toBe(false);
    expect(DECOY.lure).toBe(true);
    expect(STRIKER.armed).toBe(true);
    expect(STRIKER.lure).toBe(false);
    expect(CHASSIS.mortar.lure).toBe(false);
    expect(CHASSIS.mortar.wallBounces).toBe(0);
    expect(CHASSIS.bulwark.lure).toBe(false);
    expect(CHASSIS.decoy).toBe(DECOY);
  });

  it('lists chassis in card/column order and recognizes every id', () => {
    expect(CHASSIS_ORDER).toEqual(['striker', 'mortar', 'bulwark', 'decoy']);
    expect(isChassisId('bulwark')).toBe(true);
    expect(isChassisId('striker')).toBe(true);
    expect(isChassisId('mortar')).toBe(true);
    expect(isChassisId('decoy')).toBe(true);
    expect(isChassisId('tank')).toBe(false);
  });
});
