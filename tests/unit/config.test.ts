import { describe, expect, it } from 'vitest';

import { AIM_LINE_SHOTS, CONFIG } from '../../src/config';

describe('gameplay configuration', () => {
  it('preserves the logical arena and fixed-step defaults', () => {
    expect(CONFIG.width).toBe(960);
    expect(CONFIG.height).toBe(540);
    expect(CONFIG.tile).toBe(40);
    expect(CONFIG.gridY).toBe(10);
    expect(CONFIG.columns).toBe(24);
    expect(CONFIG.rows).toBe(13);
    expect(CONFIG.fixedStep).toBeCloseTo(1 / 120, 12);
    expect(CONFIG.maxFrameTime).toBe(0.1);
    expect(CONFIG.maxSteps).toBe(16);
  });

  it('uses the one-hit combat defaults', () => {
    expect(CONFIG.playerSpeed).toBe(125);
    expect(CONFIG.turretRotationSpeed).toBe(2.8);
    expect(CONFIG.shellSpeed).toBe(260);
    expect(CONFIG.firingCooldown).toBe(0.35);
    expect(CONFIG.magazineSize).toBe(2);
    expect(CONFIG.shellRechargeTime).toBe(1.1);
    expect(CONFIG.enemyFiringInterval).toBe(2.7);
    expect(CONFIG.playerHealth).toBe(1);
    expect(CONFIG.friendlyFire).toBe(true);
    expect(CONFIG.ownerGrace).toBe(0.15);
    expect(CONFIG.tankRadius).toBe(15);
    expect(CONFIG.shellRadius).toBe(3);
    expect(CONFIG.enemyShellSpeedFactor).toBeCloseTo(230 / 260, 10);
    expect(CONFIG.enemyTurnSpeed).toBe(1.9);
    expect(CONFIG.enemyTelegraph).toBe(0.5);
    expect(CONFIG.stickDeadzone).toBe(0.22);
    expect(CONFIG.maxProjectileContacts).toBe(4);
    expect(CONFIG.bumperBounceLimit).toBe(4);
    expect(CONFIG.bumperFlashTime).toBe(0.18);
    expect(CONFIG.separationEpsilon).toBe(0.025);
  });

  it('exposes the per-room aim guide shot budget', () => {
    expect(AIM_LINE_SHOTS).toBe(3);
  });

  it('exposes the shared revive tuning constants', () => {
    expect(CONFIG.reviveHold).toBe(1.5);
    expect(CONFIG.reviveRange).toBe(36);
    expect(CONFIG.reviveProtection).toBe(0.5);
    expect(CONFIG.reviveChargesPerRoom).toBe(1);
  });
});
