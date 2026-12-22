import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { formatHudStatus, hudAimText, hudDisabledStatus } from '../../src/presentation/hud-model';
import { createEmptyWorld, createTank } from '../../src/sim/world';

describe('hud model', () => {
  it('formats Striker status with shells and one accurate mine pip', () => {
    const player = createTank('p1', 'player', 100, 100, null, 'striker');
    player.ammo = 1;
    player.ammoRecharge = 0.55; // half of 1.1s
    player.mines = 1;
    expect(formatHudStatus(player)).toEqual({
      chassisLabel: 'STR',
      shells: { ready: 1, capacity: 2, recharge: 0.5 },
      minePips: [true],
      cooldown: null,
      bumper: null,
    });

    player.mines = 0;
    expect(formatHudStatus(player).minePips).toEqual([false]);
  });

  it('formats Mortar status as cooldown meter and no shells/mines', () => {
    const player = createTank('p1', 'player', 100, 100, null, 'mortar');
    player.cooldown = 0.9;
    expect(formatHudStatus(player)).toEqual({
      chassisLabel: 'MTR',
      shells: null,
      minePips: [],
      cooldown: { ready: false, ratio: 0.5, seconds: 0.9 },
      bumper: null,
    });
  });

  it('shows full mortar cooldown meter when ready', () => {
    const player = createTank('p1', 'player', 100, 100, null, 'mortar');
    player.cooldown = 0;
    expect(formatHudStatus(player).cooldown).toEqual({ ready: true, ratio: 1, seconds: 0 });
  });

  it('formats Bulwark as Striker shells with no mines and a bumper meter', () => {
    const player = createTank('p1', 'player', 100, 100, null, 'bulwark');
    expect(formatHudStatus(player)).toEqual({
      chassisLabel: 'BLW',
      shells: { ready: 2, capacity: 2, recharge: 0 },
      minePips: [],
      cooldown: null,
      bumper: { ready: true, ratio: 1, seconds: 0 },
    });

    player.bumperCooldown = 1.75;
    expect(formatHudStatus(player).bumper).toEqual({ ready: false, ratio: 0.5, seconds: 1.75 });
  });

  it('formats Decoy as unarmed with no shell, mine, cooldown, or bumper readouts', () => {
    const player = createTank('p1', 'player', 100, 100, null, 'decoy');
    expect(formatHudStatus(player)).toEqual({
      chassisLabel: 'DEC',
      shells: null,
      minePips: [],
      cooldown: null,
      bumper: null,
    });
    expect(hudAimText(player)).toBe('Unarmed · lures enemy fire');
  });

  it('builds aim tooltips for Striker and Mortar', () => {
    const striker = createTank('p1', 'player', 100, 100, null, 'striker');
    striker.angle = 0;
    striker.ammo = 2;
    striker.mines = 1;
    expect(hudAimText(striker)).toBe('Turret → · 0° · shells 2/2 · mines 1/1');

    const mortar = createTank('p1', 'player', 100, 100, null, 'mortar');
    mortar.angle = 0;
    mortar.cooldown = 0;
    expect(hudAimText(mortar)).toBe('Turret → · 0° · lob ready');
    mortar.cooldown = 0.9;
    expect(hudAimText(mortar)).toBe('Turret → · 0° · lob 0.9s');

    const bulwark = createTank('p1', 'player', 100, 100, null, 'bulwark');
    bulwark.angle = 0;
    bulwark.ammo = 2;
    expect(hudAimText(bulwark)).toBe('Turret → · 0° · shells 2/2 · bumper ready');
    bulwark.bumperCooldown = 1.25;
    expect(hudAimText(bulwark)).toBe('Turret → · 0° · shells 2/2 · bumper 1.3s');
  });

  it('returns repair text for dead players', () => {
    const player = createTank('p1', 'player', 100, 100, null, 'striker');
    player.alive = false;
    player.hp = 0;
    const world = createEmptyWorld('solo');
    world.players = [player];
    expect(hudAimText(player)).toBe('Repairs on room completion');
    expect(hudDisabledStatus(player, world)).toEqual({
      label: 'OUT',
      hint: 'Repairs on room completion',
      progress: null,
    });
  });

  it('shows co-op revive availability and progress from world state', () => {
    const world = createEmptyWorld('coop');
    const p1 = createTank('p1', 'player', 100, 100);
    const p2 = createTank('p2', 'player', 120, 100);
    p2.alive = false;
    p2.hp = 0;
    p2.reviveProgress = CONFIG.reviveHold / 2;
    world.players = [p1, p2];

    expect(hudDisabledStatus(p2, world)).toEqual({
      label: 'OUT · REVIVE',
      hint: '50% revived · stay close',
      progress: 0.5,
    });

    world.reviveUsed = true;
    p2.reviveProgress = 0;
    expect(hudDisabledStatus(p2, world)).toEqual({
      label: 'OUT',
      hint: 'Revive spent · repairs on room completion',
      progress: null,
    });
  });

  it('uses magazine size from config fallback (Striker capacity 2)', () => {
    expect(CONFIG.magazineSize).toBe(2);
  });
});
