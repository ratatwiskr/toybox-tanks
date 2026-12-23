import { CONFIG } from '../config';
import { BULWARK_BUMPER, CHASSIS, MORTAR_WEAPON, STRIKER, type ChassisId } from '../sim/chassis';
import type { Tank, World } from '../sim/types';
import { reviveCandidate } from '../sim/world';

export interface ShellHud {
  readonly ready: number;
  readonly capacity: number;
  readonly recharge: number; // 0..1 toward next shell
}

export interface CooldownHud {
  readonly ready: boolean;
  readonly ratio: number; // 0..1, 1 = ready
  readonly seconds: number;
}

export interface HudStatus {
  readonly chassisLabel: string;
  readonly shells: ShellHud | null;
  readonly minePips: readonly boolean[]; // true = available
  readonly cooldown: CooldownHud | null;
  readonly bumper: CooldownHud | null;
}

export interface DisabledHudStatus {
  readonly label: string;
  readonly hint: string;
  readonly progress: number | null; // 0..1 while revive is available
}

const CHASSIS_SHORT: Record<ChassisId, string> = {
  striker: 'STR',
  mortar: 'MTR',
  bulwark: 'BLW',
  decoy: 'DEC',
};

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function formatHudStatus(player: Tank): HudStatus {
  const chassis = player.chassis ?? STRIKER.id;
  const spec = CHASSIS[chassis];
  if (!spec.armed) {
    return {
      chassisLabel: CHASSIS_SHORT[chassis],
      shells: null,
      minePips: [],
      cooldown: null,
      bumper: null,
    };
  }
  if (chassis === 'mortar') {
    const total = MORTAR_WEAPON.lobCooldown;
    const remaining = Math.max(0, player.cooldown);
    return {
      chassisLabel: CHASSIS_SHORT[chassis],
      shells: null,
      minePips: [],
      cooldown: {
        ready: remaining <= 1e-8,
        ratio: clamp01(1 - remaining / total),
        seconds: remaining,
      },
      bumper: null,
    };
  }

  const capacity = spec.magazineSize;
  const ready = Math.max(0, Math.min(capacity, player.ammo));
  const recharge =
    ready >= capacity || spec.shellRechargeTime <= 0
      ? 0
      : clamp01(player.ammoRecharge / spec.shellRechargeTime);
  const minePips = Array.from({ length: spec.mineStock }, (_, index) => index < player.mines);
  const bumperRemaining = Math.max(0, player.bumperCooldown);
  return {
    chassisLabel: CHASSIS_SHORT[chassis],
    shells: { ready, capacity, recharge },
    minePips,
    cooldown: null,
    bumper:
      chassis === 'bulwark'
        ? {
            ready: bumperRemaining <= 1e-8,
            ratio: clamp01(1 - bumperRemaining / BULWARK_BUMPER.cooldown),
            seconds: bumperRemaining,
          }
        : null,
  };
}

function directionLabel(angle: number): string {
  const degrees = ((angle * 180) / Math.PI) % 360;
  const normalized = ((degrees % 360) + 360) % 360;
  const arrows = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];
  const arrow = arrows[Math.round(normalized / 45) % 8] ?? '→';
  return `${arrow} · ${String(Math.round(normalized) % 360)}°`;
}

export function hudDisabledStatus(player: Tank, world: World): DisabledHudStatus {
  if (world.runKind === 'horde') {
    return {
      label: 'Out',
      hint: world.mode === 'coop' ? 'Returns at wave clear' : 'Run over',
      progress: null,
    };
  }
  const candidate = reviveCandidate(world);
  if (candidate !== null && candidate.dead.id === player.id) {
    const progress = clamp01(player.reviveProgress / CONFIG.reviveHold);
    return {
      label: 'Out · Revive',
      hint: `${String(Math.round(progress * 100))}% revived · stay close`,
      progress,
    };
  }
  return {
    label: 'Out',
    hint: world.reviveUsed
      ? 'Revive spent · repairs on room completion'
      : 'Repairs on room completion',
    progress: null,
  };
}

export function hudAimText(player: Tank): string {
  if (!player.alive) return 'Repairs on room completion';
  if (!CHASSIS[player.chassis ?? STRIKER.id].armed) return 'Unarmed · lures enemy fire';
  const status = formatHudStatus(player);
  const dir = `Turret ${directionLabel(player.angle)}`;
  if (status.cooldown !== null) {
    const lob = status.cooldown.ready ? 'lob ready' : `lob ${status.cooldown.seconds.toFixed(1)}s`;
    return `${dir} · ${lob}`;
  }
  const shells = status.shells;
  if (status.bumper !== null) {
    const bumper = status.bumper.ready
      ? 'bumper ready'
      : `bumper ${status.bumper.seconds.toFixed(1)}s`;
    return `${dir} · shells ${String(shells?.ready ?? 0)}/${String(shells?.capacity ?? 0)} · ${bumper}`;
  }
  const mineCount = status.minePips.filter(Boolean).length;
  const mineTotal = status.minePips.length;
  return `${dir} · shells ${String(shells?.ready ?? 0)}/${String(shells?.capacity ?? 0)} · mines ${String(mineCount)}/${String(mineTotal)}`;
}
