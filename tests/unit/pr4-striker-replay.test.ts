import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import { createWorld, stepWorld } from '../../src/sim/world';
import fixture from '../fixtures/pr4-striker-replay.json';

const ROOMS = [0, 4, 8, 18] as const; // rooms 1,5,9,19
const TICKS = 20 * 120; // 20s at 120hz

type Cmd = { x: number; y: number; turn: number; fire: boolean; aim?: number };

function cmd(tick: number, playerIndex: number): Cmd {
  // Deterministic scripted inputs, no alt/mine key. Must stay stable.
  const phase = tick * 0.01 + playerIndex * 1.7;
  const x = Math.sin(phase) > 0.3 ? 1 : Math.sin(phase) < -0.3 ? -1 : 0;
  const y = Math.cos(phase * 0.9) > 0.3 ? 1 : Math.cos(phase * 0.9) < -0.3 ? -1 : 0;
  const turn = Math.sin(phase * 0.7) * 0.8;
  const fire = tick % 37 === 0;
  const aim = tick % 90 < 45 ? (phase % (Math.PI * 2)) - Math.PI : undefined;
  return aim === undefined ? { x, y, turn, fire } : { x, y, turn, fire, aim };
}

function round(value: number): number {
  return Number(value.toFixed(6));
}

function round4(value: number): number {
  return Number(value.toFixed(4));
}

function snap(world: ReturnType<typeof createWorld>) {
  return {
    room: world.room,
    mode: world.mode,
    state: world.state,
    time: round(world.time),
    nextShell: world.nextShell,
    nextMine: world.nextMine,
    shots: world.shots,
    bounces: world.bounces,
    rngState: world.rngState,
    players: world.players.map((p) => ({
      id: p.id,
      x: round4(p.x),
      y: round4(p.y),
      angle: round(p.angle),
      hp: p.hp,
      alive: p.alive,
      ammo: p.ammo,
      ammoRecharge: round(p.ammoRecharge),
      cooldown: round(p.cooldown),
      mineCooldown: round(p.mineCooldown),
      vx: round4(p.vx),
      vy: round4(p.vy),
      track: round4(p.track),
    })),
    enemies: world.enemies.map((e) => ({
      id: e.id,
      kind: e.kind,
      x: round4(e.x),
      y: round4(e.y),
      angle: round(e.angle),
      hp: e.hp,
      alive: e.alive,
      cooldown: round(e.cooldown),
      charge: round(e.charge),
      stun: round(e.stun),
      targetId: e.targetId,
    })),
    shells: world.shells.map((s) => ({
      id: s.id,
      owner: s.owner,
      x: round4(s.x),
      y: round4(s.y),
      vx: round4(s.vx),
      vy: round4(s.vy),
      bounces: s.bounces,
      age: round(s.age),
      dead: s.dead,
    })),
    mines: world.mines.map((m) => ({
      id: m.id,
      owner: m.owner.id,
      x: round4(m.x),
      y: round4(m.y),
      armed: round(m.armed),
      dead: m.dead,
      fuse: m.fuse === undefined ? null : round(m.fuse),
    })),
    poms: world.poms.map((p) => ({
      id: p.id,
      x: round4(p.x),
      y: round4(p.y),
      tx: round4(p.tx),
      ty: round4(p.ty),
      flight: round(p.flight),
      dead: p.dead,
    })),
    corks: world.corks
      .filter((c) => c.destroyed || c.hitsRemaining !== 3)
      .map((c) => ({ id: c.id, hitsRemaining: c.hitsRemaining, destroyed: c.destroyed })),
    effectsCount: world.effects.length,
    decalsCount: world.decals.length,
    eventsTail: world.events.slice(-5),
  };
}

describe('PR4 foundation golden replay (Striker+Striker, no mines)', () => {
  it('matches base behavior for rooms 1/5/9/19 over 20s scripted inputs', () => {
    const result: Record<string, unknown> = {};
    for (const room of ROOMS) {
      const world = createWorld(room, 'coop');
      for (let t = 0; t < TICKS; t++) {
        const cmds = world.players.map((_, i) => cmd(t, i));
        stepWorld(world, CONFIG.fixedStep, cmds);
      }
      result[`room${room}`] = snap(world);
    }
    expect(result).toEqual(fixture);
  });
});
