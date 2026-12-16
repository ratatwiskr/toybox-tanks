import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { formatHudStatus, hudAimText } from '../../src/presentation/hud-model';
import { createTank } from '../../src/sim/world';

describe('hud model', () => {
  it('formats Striker status with shells and mine pips', () => {
    const player = createTank('p1', 'player', 100, 100, null, 'striker');
    player.ammo = 1;
    player.ammoRecharge = 0.55; // half of 1.1s
    player.mines = 1;
    expect(formatHudStatus(player)).toEqual({
      chassisLabel: 'STR',
      shells: { ready: 1, capacity: 2, recharge: 0.5 },
      minePips: [true, false],
      cooldown: null,
    });
  });

  it('formats Mortar status as cooldown meter and no shells/mines', () => {
    const player = createTank('p1', 'player', 100, 100, null, 'mortar');
    player.cooldown = 0.9;
    expect(formatHudStatus(player)).toEqual({
      chassisLabel: 'MTR',
      shells: null,
      minePips: [],
      cooldown: { ready: false, ratio: 0.5, seconds: 0.9 },
    });
  });

  it('shows full mortar cooldown meter when ready', () => {
    const player = createTank('p1', 'player', 100, 100, null, 'mortar');
    player.cooldown = 0;
    expect(formatHudStatus(player).cooldown).toEqual({ ready: true, ratio: 1, seconds: 0 });
  });

  it('builds aim tooltips for Striker and Mortar', () => {
    const striker = createTank('p1', 'player', 100, 100, null, 'striker');
    striker.angle = 0;
    striker.ammo = 2;
    striker.mines = 2;
    expect(hudAimText(striker)).toBe('Turret → · 0° · shells 2/2 · mines 2/2');

    const mortar = createTank('p1', 'player', 100, 100, null, 'mortar');
    mortar.angle = 0;
    mortar.cooldown = 0;
    expect(hudAimText(mortar)).toBe('Turret → · 0° · lob ready');
    mortar.cooldown = 0.9;
    expect(hudAimText(mortar)).toBe('Turret → · 0° · lob 0.9s');
  });

  it('returns repair text for dead players', () => {
    const player = createTank('p1', 'player', 100, 100, null, 'striker');
    player.alive = false;
    player.hp = 0;
    expect(hudAimText(player)).toBe('Repairs on room completion');
  });

  it('uses magazine size from config fallback (Striker capacity 2)', () => {
    expect(CONFIG.magazineSize).toBe(2);
  });
});
