import { CONFIG } from '../config';
import { GROUND_LOCK_TIME, MINE } from './kinds';

export type ChassisId = 'striker' | 'mortar' | 'bulwark' | 'decoy';

export const CHASSIS_ORDER: readonly ChassisId[] = ['striker', 'mortar', 'bulwark', 'decoy'];

export interface ChassisSpec {
  readonly id: ChassisId;
  readonly speed: number;
  readonly shellSpeed: number;
  readonly firingCooldown: number;
  readonly magazineSize: number;
  readonly shellRechargeTime: number;
  readonly mineStock: number;
  readonly mineLayCooldown: number;
  readonly wallBounces: 0 | 1;
  // False for a hull with no turret or weapon of any kind.
  readonly armed: boolean;
  // Enemies prefer an eligible visible lure as their player target.
  readonly lure: boolean;
}

export const STRIKER: ChassisSpec = {
  id: 'striker',
  speed: CONFIG.playerSpeed,
  shellSpeed: CONFIG.shellSpeed,
  firingCooldown: CONFIG.firingCooldown,
  magazineSize: CONFIG.magazineSize,
  shellRechargeTime: CONFIG.shellRechargeTime,
  mineStock: 1,
  mineLayCooldown: 0.5,
  wallBounces: 1,
  armed: true,
  lure: false,
};

export const MORTAR: ChassisSpec = {
  id: 'mortar',
  speed: 85,
  shellSpeed: 150,
  firingCooldown: 1.0,
  magazineSize: 1,
  shellRechargeTime: 1.0,
  mineStock: 2,
  mineLayCooldown: 0.5,
  wallBounces: 1,
  armed: true,
  lure: false,
};

export const BULWARK: ChassisSpec = {
  id: 'bulwark',
  speed: 100,
  shellSpeed: CONFIG.shellSpeed,
  firingCooldown: CONFIG.firingCooldown,
  magazineSize: CONFIG.magazineSize,
  shellRechargeTime: CONFIG.shellRechargeTime,
  mineStock: 0,
  mineLayCooldown: 0.5,
  wallBounces: 0,
  armed: true,
  lure: false,
};

export const DECOY: ChassisSpec = {
  id: 'decoy',
  speed: 165,
  shellSpeed: 0,
  firingCooldown: 0,
  magazineSize: 0,
  shellRechargeTime: 0,
  mineStock: 0,
  mineLayCooldown: 0.5,
  wallBounces: 0,
  armed: false,
  lure: true,
};

// Front bumper: total arc around the hull heading and recharge after one deflection.
export const BULWARK_BUMPER = {
  arc: Math.PI / 2,
  cooldown: 3.5,
} as const;

export const MORTAR_WEAPON = {
  tapMax: 0.25,
  minRange: 100,
  maxRange: 360,
  rangeRate: 260,
  flight: 1.0,
  // Player arcs hit as hard as mines; enemy Lobber poms keep KINDS.lobber.blast.
  blast: MINE.blast,
  lobCooldown: 1.8,
  // After launch the mortar stays locked to the floor; the same value caps a
  // hold so charge time and recovery time cannot drift apart.
  groundLock: GROUND_LOCK_TIME,
} as const;

export const CHASSIS: Record<ChassisId, ChassisSpec> = {
  striker: STRIKER,
  mortar: MORTAR,
  bulwark: BULWARK,
  decoy: DECOY,
};

export type PlayerLoadout = readonly [ChassisId, ChassisId];

export const DEFAULT_LOADOUT: PlayerLoadout = ['striker', 'striker'];

export function isChassisId(value: string): value is ChassisId {
  return CHASSIS_ORDER.some((id) => id === value);
}

export function parseLoadout(raw: string | null | undefined): PlayerLoadout {
  if (raw === null || raw === undefined || raw.trim() === '') return DEFAULT_LOADOUT;
  const parts = raw.split(',').map((part) => part.trim().toLowerCase());
  const p1 = parts[0] !== undefined && isChassisId(parts[0]) ? parts[0] : DEFAULT_LOADOUT[0];
  const p2 = parts[1] !== undefined && isChassisId(parts[1]) ? parts[1] : DEFAULT_LOADOUT[1];
  return [p1, p2];
}

export function chassisForId(id: ChassisId): ChassisSpec {
  return CHASSIS[id];
}
