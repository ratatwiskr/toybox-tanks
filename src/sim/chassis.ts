import { CONFIG } from '../config';

export type ChassisId = 'striker' | 'mortar';

export interface ChassisSpec {
  readonly id: ChassisId;
  readonly speed: number;
  readonly shellSpeed: number;
  readonly firingCooldown: number;
  readonly magazineSize: number;
  readonly shellRechargeTime: number;
  readonly mineStock: number;
  readonly mineLayCooldown: number;
}

export const STRIKER: ChassisSpec = {
  id: 'striker',
  speed: CONFIG.playerSpeed,
  shellSpeed: CONFIG.shellSpeed,
  firingCooldown: CONFIG.firingCooldown,
  magazineSize: CONFIG.magazineSize,
  shellRechargeTime: CONFIG.shellRechargeTime,
  mineStock: 2,
  mineLayCooldown: 0.5,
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
};

export const CHASSIS: Record<ChassisId, ChassisSpec> = {
  striker: STRIKER,
  mortar: MORTAR,
};

export type PlayerLoadout = readonly [ChassisId, ChassisId];

export const DEFAULT_LOADOUT: PlayerLoadout = ['striker', 'striker'];

export function chassisForId(id: ChassisId): ChassisSpec {
  return CHASSIS[id];
}
