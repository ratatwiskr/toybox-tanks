import { CHASSIS, MORTAR_WEAPON, STRIKER, type ChassisId } from '../sim/chassis';
import type { Tank } from '../sim/types';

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
}

const CHASSIS_SHORT: Record<ChassisId, string> = {
  striker: 'STR',
  mortar: 'MTR',
};

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function formatHudStatus(player: Tank): HudStatus {
  const chassis = player.chassis ?? STRIKER.id;
  const spec = CHASSIS[chassis];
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
    };
  }

  const capacity = spec.magazineSize;
  const ready = Math.max(0, Math.min(capacity, player.ammo));
  const recharge =
    ready >= capacity || spec.shellRechargeTime <= 0
      ? 0
      : clamp01(player.ammoRecharge / spec.shellRechargeTime);
  const minePips = Array.from({ length: spec.mineStock }, (_, index) => index < player.mines);
  return {
    chassisLabel: CHASSIS_SHORT[chassis],
    shells: { ready, capacity, recharge },
    minePips,
    cooldown: null,
  };
}

function directionLabel(angle: number): string {
  const degrees = ((angle * 180) / Math.PI) % 360;
  const normalized = ((degrees % 360) + 360) % 360;
  const arrows = ['→', '↘', '↓', '↙', '←', '↖', '↑', '↗'];
  const arrow = arrows[Math.round(normalized / 45) % 8] ?? '→';
  return `${arrow} · ${String(Math.round(normalized) % 360)}°`;
}

export function hudAimText(player: Tank): string {
  if (!player.alive) return 'Repairs on room completion';
  const status = formatHudStatus(player);
  const dir = `Turret ${directionLabel(player.angle)}`;
  if (status.cooldown !== null) {
    const lob = status.cooldown.ready ? 'lob ready' : `lob ${status.cooldown.seconds.toFixed(1)}s`;
    return `${dir} · ${lob}`;
  }
  const shells = status.shells;
  const mineCount = status.minePips.filter(Boolean).length;
  const mineTotal = status.minePips.length;
  return `${dir} · shells ${String(shells?.ready ?? 0)}/${String(shells?.capacity ?? 0)} · mines ${String(mineCount)}/${String(mineTotal)}`;
}
