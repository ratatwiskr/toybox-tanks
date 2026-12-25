// Aim guide budget per player per room; hidden after this many successful shots.
export const AIM_LINE_SHOTS = 3;

// Gameplay defaults. Speeds are logical pixels per second; angles are radians.
export const CONFIG = {
  width: 960,
  height: 540,
  tile: 40,
  gridY: 10,
  columns: 24,
  rows: 13,
  fixedStep: 1 / 120,
  maxFrameTime: 0.1,
  maxSteps: 16,
  playerSpeed: 125,
  turretRotationSpeed: 2.8,
  hullTurnSpeed: 2.4,
  shellSpeed: 260,
  firingCooldown: 0.35,
  magazineSize: 2,
  shellRechargeTime: 1.1,
  enemyFiringInterval: 2.7,
  playerHealth: 1,
  friendlyFire: true,
  ownerGrace: 0.15,
  tankRadius: 15,
  shellRadius: 3,
  enemyShellSpeedFactor: 230 / 260,
  enemyTurnSpeed: 1.9,
  enemyTelegraph: 0.5,
  stickDeadzone: 0.22,
  maxProjectileContacts: 4,
  bumperBounceLimit: 4,
  bumperFlashTime: 0.18,
  separationEpsilon: 0.025,
  reviveHold: 1.5,
  reviveTickInterval: 0.25,
  reviveRange: 36,
  reviveProtection: 0.5,
  reviveChargesPerRoom: 1,
} as const;

export type GameConfig = typeof CONFIG;
