import { CONFIG } from '../config';
import type { EasyModeSetting, FriendlyFireMode, RuleSettings, Tank, World } from './types';

export const EASY_MODE_ORDER: readonly EasyModeSetting[] = ['off', '2', '3', 'invulnerable'];
export const FRIENDLY_FIRE_ORDER: readonly FriendlyFireMode[] = ['on', 'off', 'self', 'freeze'];

// Self-hit freezes replace friendly damage for a short, readable pause.
export const FRIENDLY_FREEZE_TIME = 0.3;

export const DEFAULT_RULES: RuleSettings = {
  friendlyFire: 'on',
  easyMode: ['off', 'off'],
};

export function isEasyModeSetting(value: string): value is EasyModeSetting {
  return EASY_MODE_ORDER.some((mode) => mode === value);
}

export function isFriendlyFireMode(value: string): value is FriendlyFireMode {
  return FRIENDLY_FIRE_ORDER.some((mode) => mode === value);
}

export function nextEasyModeSetting(current: EasyModeSetting): EasyModeSetting {
  const index = EASY_MODE_ORDER.indexOf(current);
  return EASY_MODE_ORDER[(index + 1) % EASY_MODE_ORDER.length] ?? 'off';
}

export function nextFriendlyFireMode(current: FriendlyFireMode): FriendlyFireMode {
  const index = FRIENDLY_FIRE_ORDER.indexOf(current);
  return FRIENDLY_FIRE_ORDER[(index + 1) % FRIENDLY_FIRE_ORDER.length] ?? 'on';
}

export function easyModeHp(mode: EasyModeSetting): number {
  if (mode === '2') return 2;
  if (mode === '3') return 3;
  return CONFIG.playerHealth;
}

export function cloneRules(rules: RuleSettings): RuleSettings {
  return {
    friendlyFire: rules.friendlyFire,
    easyMode: [rules.easyMode[0], rules.easyMode[1]],
  };
}

// A world creation fills the assisted tank to full HP. A live Options change
// keeps its current damage but clamps it to the new maximum.
export function applyEasyMode(tank: Tank, mode: EasyModeSetting, resetHp = true): void {
  tank.maxHp = easyModeHp(mode);
  tank.invulnerable = mode === 'invulnerable';
  if (!tank.alive) {
    tank.hp = 0;
    return;
  }
  if (resetHp || tank.invulnerable) {
    tank.hp = tank.maxHp;
  } else {
    tank.hp = Math.min(tank.maxHp, Math.max(1, tank.hp));
  }
}

export function applyRulesToWorld(world: World, rules: RuleSettings): void {
  world.rules = cloneRules(rules);
  world.players.forEach((player, index) => {
    const mode = rules.easyMode[index === 0 ? 0 : 1];
    applyEasyMode(player, mode, false);
  });
}

export function freezeTank(tank: Tank, time = FRIENDLY_FREEZE_TIME): void {
  tank.freeze = Math.max(tank.freeze, time);
}
