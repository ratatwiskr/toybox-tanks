import { CONFIG } from '../config';
import type { MapData } from './maps';
import type { CombatPivotPreset, CombatPivotRules, World } from './types';

// Single dev/playtest elimination room for the #83 PR 2 combat pivot.
// Kept outside MAPS so the existing 19-room campaign and its order stay intact.
export const COMBAT_PIVOT_MAP: MapData = {
  name: 'Pivot Room: Crossfire',
  hint: 'One-hit playtest: 2-shell recharge, lethal teammates, press R to retry.',
  expectedEnemies: 2,
  grid: `......................
...S..............S...
..##..............##..
.........####.........
.........####.........
.....##........##.....
......................
...###..........###...
......................
...1..............2...
......................`,
};

// Explicit knob table for comparing slower pivot movement against current
// baseline movement without changing the room geometry or opponents.
export const COMBAT_PIVOT_PRESETS: Readonly<Record<CombatPivotPreset, CombatPivotRules>> = {
  pivot: {
    preset: 'pivot',
    playerHealth: 1,
    playerSpeed: 125,
    shellSpeed: 260,
    enemyShellSpeedFactor: 230 / 260,
    magazineSize: 2,
    shellRechargeTime: 1.1,
    firingCooldown: 0.35,
    ownerGrace: CONFIG.ownerGrace,
    friendlyFire: true,
    allowAltWeapon: false,
    allowSharedRetry: true,
  },
  'baseline-speed': {
    preset: 'baseline-speed',
    playerHealth: 1,
    playerSpeed: CONFIG.playerSpeed,
    shellSpeed: CONFIG.shellSpeed,
    enemyShellSpeedFactor: CONFIG.enemyShellSpeedFactor,
    magazineSize: 2,
    shellRechargeTime: 1.1,
    firingCooldown: 0.35,
    ownerGrace: CONFIG.ownerGrace,
    friendlyFire: true,
    allowAltWeapon: false,
    allowSharedRetry: true,
  },
};

export function resolveCombatPivotRules(
  input: CombatPivotPreset | Partial<CombatPivotRules> = 'pivot',
): CombatPivotRules {
  if (typeof input === 'string') {
    return COMBAT_PIVOT_PRESETS[input];
  }
  const base = COMBAT_PIVOT_PRESETS[input.preset ?? 'pivot'];
  return { ...base, ...input };
}

// Shared retry works during active play in the pivot room (including when one
// co-op player is downed and the other is still alive), while preserving
// defeat-only retry outside the pivot room.
export function canTriggerSharedRetry(world: Pick<World, 'state' | 'pivot'>): boolean {
  if (world.pivot?.allowSharedRetry === true) {
    return world.state === 'playing' || world.state === 'defeat' || world.state === 'cleared';
  }
  return world.state === 'defeat';
}
