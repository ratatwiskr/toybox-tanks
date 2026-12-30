import { describe, expect, it } from 'vitest';

import { CONFIG } from '../../src/config';
import type { VisualOptions } from '../../src/render/visual-options';
import { HORDES, MAPS } from '../../src/sim/maps';
import { createTestBridge } from '../../src/test-bridge';
import type { TestBridgeHost } from '../../src/test-bridge';
import type { Command, World } from '../../src/sim/types';
import { createEmptyWorld, createWorld } from '../../src/sim/world';

function neutral(): Command {
  return { x: 0, y: 0, turn: 0, fire: false };
}

function roomAt(index: number): (typeof MAPS)[number] {
  const map = MAPS[index];
  if (map === undefined) {
    throw new Error(`Missing map at room ${String(index)}`);
  }
  return map;
}

interface Harness {
  readonly host: TestBridgeHost;
  world(): World;
  manualClock(): boolean;
  renders(): number;
  cleared(): boolean;
  errors(): string;
  levelSelectMode(): string | null;
  levelSelectRunKind(): string | null;
  levelSelectRoom(): number | null;
  optionsShown(): boolean;
  tanksShown(): boolean;
  tanksRestartConfirmShown(): boolean;
  defeatDetailsShown(): boolean;
  primedBest(): number | null;
  theme(): string;
  visualOptions(): Partial<VisualOptions> | null;
  setCommands(commands: readonly Command[]): void;
}

function harness(): Harness {
  let world = createWorld(0, 'coop');
  let manual = false;
  let renders = 0;
  let clearCalls = 0;
  let errorMessage = '';
  let levelSelectMode: string | null = null;
  let levelSelectRunKind: string | null = null;
  let levelSelectRoom: number | null = null;
  let options = false;
  let tanks = false;
  let tanksRestartConfirm = false;
  let defeatDetails = false;
  let primedBest: number | null = null;
  let theme = 'default';
  let visualOptions: Partial<VisualOptions> | null = null;
  let sampled: readonly Command[] = [neutral(), neutral()];

  const host: TestBridgeHost = {
    getWorld: () => world,
    replaceWorld: (next) => {
      world = next;
    },
    readCommands: () => sampled,
    takeClock: () => {
      manual = true;
    },
    sync: () => undefined,
    render: () => {
      renders += 1;
    },
    clearInput: () => {
      clearCalls += 1;
    },
    showError: (message) => {
      errorMessage = message;
      world = createEmptyWorld('coop');
      world.state = 'error';
    },
    setTheme: (id) => {
      theme = id;
      return Promise.resolve();
    },
    setVisualOptions: (options) => {
      visualOptions = options;
    },
    showLevelSelect: (mode, runKind, room) => {
      levelSelectMode = mode;
      levelSelectRunKind = runKind ?? 'campaign';
      levelSelectRoom = room ?? null;
    },
    showOptions: () => {
      options = true;
    },
    showTanks: () => {
      tanks = true;
    },
    showTanksRestartConfirm: () => {
      tanksRestartConfirm = true;
    },
    showDefeatDetails: () => {
      defeatDetails = true;
    },
    primeHordeSessionBest: (best) => {
      primedBest = best;
    },
  };

  return {
    host,
    world: () => world,
    manualClock: () => manual,
    renders: () => renders,
    cleared: () => clearCalls > 0,
    errors: () => errorMessage,
    levelSelectMode: () => levelSelectMode,
    levelSelectRunKind: () => levelSelectRunKind,
    levelSelectRoom: () => levelSelectRoom,
    optionsShown: () => options,
    tanksShown: () => tanks,
    tanksRestartConfirmShown: () => tanksRestartConfirm,
    defeatDetailsShown: () => defeatDetails,
    primedBest: () => primedBest,
    theme: () => theme,
    visualOptions: () => visualOptions,
    setCommands: (commands) => {
      sampled = commands;
    },
  };
}

describe('test bridge', () => {
  it('loads curated coop and room scenarios with stable snapshots', () => {
    const state = harness();
    const bridge = createTestBridge(state.host);

    const coop = bridge.loadScenario('coop');
    expect(coop.room).toBe(0);
    expect(coop.mode).toBe('coop');
    expect(coop.players).toHaveLength(2);
    expect(coop.enemies).toHaveLength(roomAt(0).expectedEnemies);
    expect(state.manualClock()).toBe(true);

    const roomIndex = MAPS.length - 1;
    const room = bridge.loadScenario('room', { room: roomIndex, mode: 'solo' });
    expect(room.room).toBe(roomIndex);
    expect(room.mode).toBe('solo');
    expect(room.players).toHaveLength(1);
    const cells = roomAt(roomIndex).grid.replaceAll('\n', '');
    const uppercaseEnemies = Array.from(cells).filter((cell) => 'SRBLM'.includes(cell)).length;
    expect(room.enemies).toHaveLength(uppercaseEnemies);
  });

  it('loads the level-select scenario and asks the host to show the overlay', () => {
    const state = harness();
    const bridge = createTestBridge(state.host);

    const coop = bridge.loadScenario('level-select');
    expect(coop.state).toBe('menu');
    expect(coop.mode).toBe('coop');
    expect(state.levelSelectMode()).toBe('coop');

    const solo = bridge.loadScenario('level-select', { mode: 'solo' });
    expect(solo.players).toHaveLength(1);
    expect(state.levelSelectMode()).toBe('solo');
    expect(state.levelSelectRunKind()).toBe('campaign');

    const horde = bridge.loadScenario('level-select', { mode: 'coop', runKind: 'horde' });
    expect(horde.runKind).toBe('campaign');
    expect(state.levelSelectMode()).toBe('coop');
    expect(state.levelSelectRunKind()).toBe('horde');
    expect(state.levelSelectRoom()).toBeNull();

    bridge.loadScenario('level-select', { mode: 'coop', room: 6 });
    expect(state.levelSelectRoom()).toBe(6);
  });

  it('loads the options scenario and asks the host to show the options screen', () => {
    const state = harness();
    const bridge = createTestBridge(state.host);

    const options = bridge.loadScenario('options');
    expect(options.state).toBe('menu');
    expect(options.players).toHaveLength(2);
    expect(state.optionsShown()).toBe(true);
  });

  it('applies scenario rule options to worlds and snapshots', () => {
    const state = harness();
    const bridge = createTestBridge(state.host);

    const snapshot = bridge.loadScenario('coop', {
      rules: { friendlyFire: 'freeze', easyMode: ['3', 'invulnerable'] },
    });

    expect(snapshot.rules).toEqual({ friendlyFire: 'freeze', easyMode: ['3', 'invulnerable'] });
    expect(snapshot.players.map((player) => player.maxHp)).toEqual([3, CONFIG.playerHealth]);
    expect(snapshot.players.map((player) => player.invulnerable)).toEqual([false, true]);
    expect(snapshot.players.every((player) => player.freeze === 0)).toBe(true);
    expect(state.world().rules.friendlyFire).toBe('freeze');
  });

  it('switches style through the host and rejects unsupported hosts', async () => {
    const state = harness();
    const bridge = createTestBridge(state.host);
    bridge.loadScenario('options');

    const snapshot = await bridge.setTheme('example');
    expect(state.theme()).toBe('example');
    expect(snapshot.state).toBe('menu');

    delete state.host.setTheme;
    await expect(bridge.setTheme('default')).rejects.toThrow('not available');
  });

  it('forwards visual options to the host and rejects unsupported hosts', () => {
    const state = harness();
    const bridge = createTestBridge(state.host);

    bridge.setVisualOptions({ shellTrails: false, haloGuides: false });
    expect(state.visualOptions()).toEqual({ shellTrails: false, haloGuides: false });

    delete state.host.setVisualOptions;
    expect(() => {
      bridge.setVisualOptions({ shellTrails: true });
    }).toThrow('not available');
  });

  it('loads chassis-aware scenarios for the loadout UI and new weapon states', () => {
    const state = harness();
    const bridge = createTestBridge(state.host);

    const tanks = bridge.loadScenario('tanks');
    expect(tanks.state).toBe('menu');
    expect(tanks.players.map((player) => player.chassis)).toEqual(['striker', 'mortar']);
    expect(state.tanksShown()).toBe(true);

    const restartConfirm = bridge.loadScenario('tanks-restart-confirm');
    expect(restartConfirm.state).toBe('paused');
    expect(restartConfirm.players.map((player) => player.chassis)).toEqual(['striker', 'striker']);
    expect(state.tanksRestartConfirmShown()).toBe(true);

    const charge = bridge.loadScenario('mortar-charge');
    expect(charge.players[0]?.chassis).toBe('mortar');
    expect(charge.players[0]?.fireHeld).toBeGreaterThan(0.25);

    const chain = bridge.loadScenario('mine-chain');
    expect(chain.mines).toHaveLength(1);
    expect(chain.mines[0]?.state).toBe('warning');

    const custom = bridge.loadScenario('coop', { chassis: 'mortar,striker' });
    expect(custom.players.map((player) => player.chassis)).toEqual(['mortar', 'striker']);

    const bulwark = bridge.loadScenario('coop', { chassis: ['bulwark', 'bulwark'] });
    expect(bulwark.players.map((player) => player.chassis)).toEqual(['bulwark', 'bulwark']);
    expect(bulwark.players[0]?.hullAngle).toBeCloseTo(-Math.PI / 2, 9);
    expect(bulwark.players[0]?.bumperCooldown).toBe(0);

    const decoy = bridge.loadScenario('coop', { chassis: ['decoy', 'striker'] });
    expect(decoy.players.map((player) => player.chassis)).toEqual(['decoy', 'striker']);
    expect(decoy.players[0]?.ammo).toBe(0);
    expect(decoy.players[0]?.mines).toBe(0);
  });

  it('builds deterministic Bulwark deflect and cooldown scenarios', () => {
    const state = harness();
    const bridge = createTestBridge(state.host);

    const deflect = bridge.loadScenario('bulwark-deflect');
    expect(deflect.players[0]?.chassis).toBe('bulwark');
    expect(deflect.players[0]?.alive).toBe(true);
    expect(deflect.players[0]?.hullAngle).toBe(0);
    expect(deflect.players[0]?.bumperCooldown).toBeCloseTo(3.5, 6);
    expect(deflect.shells).toHaveLength(1);
    expect(deflect.shells[0]).toMatchObject({ owner: 's0', bounces: 1, maxBounces: 1 });
    expect(deflect.shells[0]?.vx).toBeCloseTo(CONFIG.shellSpeed, 6);
    expect(deflect.events.some((entry) => entry.includes('Bumper · p1'))).toBe(true);

    const first = bridge.loadScenario('bulwark-deflect');
    const second = bridge.loadScenario('bulwark-deflect');
    expect(second).toEqual(first);

    const cooldown = bridge.loadScenario('bulwark-cooldown');
    expect(cooldown.players[0]?.chassis).toBe('bulwark');
    expect(cooldown.players[0]?.bumperCooldown).toBeCloseTo(1.75, 9);
  });

  it('rejects invalid room options and advance counts', () => {
    const state = harness();
    const bridge = createTestBridge(state.host);

    expect(() => bridge.loadScenario('room', { room: MAPS.length })).toThrow(/Room must be/);
    expect(() => bridge.loadScenario('room', { room: -1 })).toThrow(/Room must be/);
    expect(() => bridge.advanceTicks(1.5)).toThrow(/integer/);
    expect(() => bridge.advanceTicks(100_001)).toThrow(/integer/);
  });

  it('builds an active shell and disabled-player scene', () => {
    const state = harness();
    const bridge = createTestBridge(state.host);

    const shot = bridge.loadScenario('active-shot');
    expect(shot.shells).toHaveLength(1);
    expect(shot.shells[0]?.owner).toBe('p1');
    expect(shot.shots).toBe(1);

    const disabled = bridge.loadScenario('disabled-player');
    expect(disabled.players[1]?.alive).toBe(false);
    expect(disabled.players[1]?.hp).toBe(0);
  });

  it('builds revive progress and protection scenes from stable state', () => {
    const state = harness();
    const bridge = createTestBridge(state.host);

    const progress = bridge.loadScenario('revive-progress');
    expect(progress.reviveUsed).toBe(false);
    expect(progress.players[1]?.alive).toBe(false);
    expect(progress.players[1]?.reviveProgress).toBeCloseTo(CONFIG.reviveHold / 2, 8);

    const protectedScene = bridge.loadScenario('revive-protected');
    expect(protectedScene.reviveUsed).toBe(true);
    expect(protectedScene.players[1]?.alive).toBe(true);
    expect(protectedScene.players[1]?.invuln).toBeCloseTo(CONFIG.reviveProtection, 8);
  });

  it('builds outcome and error scenarios through the real evaluator', () => {
    const state = harness();
    const bridge = createTestBridge(state.host);

    expect(bridge.loadScenario('cleared').state).toBe('cleared');
    expect(bridge.loadScenario('defeat').state).toBe('defeat');
    expect(state.defeatDetailsShown()).toBe(false);
    expect(bridge.loadScenario('defeat', { defeatDetails: true }).state).toBe('defeat');
    expect(state.defeatDetailsShown()).toBe(true);
    expect(bridge.loadScenario('completed').state).toBe('completed');

    const error = bridge.loadScenario('error');
    expect(error.state).toBe('error');
    expect(state.errors()).toMatch(/invalid room/);
  });

  it('advances by an explicit fixed tick count without real time', () => {
    const state = harness();
    const bridge = createTestBridge(state.host);
    bridge.loadScenario('coop');

    const before = bridge.snapshot();
    const after = bridge.advanceTicks(120);
    expect(after.ticks).toBe(120);
    expect(after.time).toBeCloseTo(1, 6);
    expect(after.players).toEqual(before.players);
  });

  it('samples the real input adapter when requested', () => {
    const state = harness();
    const bridge = createTestBridge(state.host);
    bridge.loadScenario('coop');

    const before = bridge.snapshot();
    state.setCommands([{ x: 1, y: 0, turn: 0, fire: false }, neutral()]);
    const after = bridge.advanceTicks(12, { sampleInput: true });

    const first = after.players[0];
    const previous = before.players[0];
    expect(first).toBeDefined();
    expect(previous).toBeDefined();
    if (first === undefined || previous === undefined) {
      return;
    }
    expect(first.x).toBeGreaterThan(previous.x);
    expect(first.y).toBeCloseTo(previous.y, 6);
  });

  it('is deterministic for the same explicit command sequence', () => {
    const state = harness();
    const bridge = createTestBridge(state.host);

    bridge.loadScenario('coop');
    const commands = Array.from({ length: 30 }, () => ({
      x: 1,
      y: 0.2,
      turn: 0.3,
      fire: false,
    }));
    const first = bridge.advanceTicks(commands.length, { commands });
    const firstSnapshot = bridge.snapshot();

    bridge.loadScenario('coop');
    const second = bridge.advanceTicks(commands.length, { commands });
    expect(second).toEqual(first);
    expect(bridge.snapshot()).toEqual(firstSnapshot);
  });

  it('exposes mine and pom counts and forwards alt commands', () => {
    const state = harness();
    const bridge = createTestBridge(state.host);
    bridge.loadScenario('coop');

    const before = bridge.snapshot();
    expect(before.mines).toEqual([]);
    expect(before.poms).toEqual([]);
    expect(before.nextMine).toBe(0);

    const after = bridge.advanceTicks(1, {
      commands: [{ ...neutral(), alt: true }, neutral()],
    });

    expect(after.mines).toHaveLength(1);
    expect(after.mines[0]?.owner).toBe('p1');
    expect(after.nextMine).toBe(1);
    expect(after.poms).toEqual([]);
  });

  it('builds horde scenarios with gates, waves, wave revive, and defeat state', () => {
    const state = harness();
    const bridge = createTestBridge(state.host);

    const base = bridge.loadScenario('horde');
    expect(base.runKind).toBe('horde');
    expect(base.gates).toHaveLength(4);
    expect(base.horde?.phase).toBe('intermission');
    expect(base.horde?.wave).toBe(1);
    expect(base.enemies).toEqual([]);
    expect(base.players).toHaveLength(2);

    const solo = bridge.loadScenario('horde', { mode: 'solo', room: 1 });
    expect(solo.players).toHaveLength(1);
    expect(solo.room).toBe(1);
    expect(solo.gates).toHaveLength(2);

    const telegraph = bridge.loadScenario('horde-gate-telegraph', { room: 1 });
    expect(telegraph.horde?.phase).toBe('gate-telegraph');
    expect(telegraph.horde?.activeGates).toHaveLength(2);
    expect(telegraph.horde?.queue.length).toBeGreaterThan(0);

    const fighting = bridge.loadScenario('horde-fighting');
    expect(fighting.state).toBe('playing');
    expect(fighting.enemies.length).toBeGreaterThanOrEqual(2);
    expect(fighting.players.every((player) => player.alive)).toBe(true);
    expect(fighting.horde?.phase).not.toBe('intermission');

    const revive = bridge.loadScenario('horde-revive');
    expect(revive.state).toBe('playing');
    expect(revive.horde?.phase).toBe('intermission');
    expect(revive.horde?.wave).toBe(2);
    expect(revive.horde?.stats.waveRevives).toBe(1);
    expect(revive.players.every((player) => player.alive)).toBe(true);
    expect(revive.players[1]?.invuln).toBeGreaterThan(0);

    const defeat = bridge.loadScenario('horde-defeat');
    expect(defeat.state).toBe('defeat');
    expect(defeat.horde?.stats.wavesCleared).toBe(3);
    expect(defeat.players.every((player) => !player.alive)).toBe(true);
    expect(state.primedBest()).toBe(3);

    expect(bridge.loadScenario('horde-fighting')).toEqual(fighting);
    expect(() => bridge.loadScenario('horde', { room: HORDES.length })).toThrow(
      new RegExp(`Room must be an integer from 0 to ${String(HORDES.length - 1)}`),
    );
  });

  it('rejects mixed command and sampled-input modes', () => {
    const state = harness();
    const bridge = createTestBridge(state.host);
    bridge.loadScenario('coop');

    expect(() => bridge.advanceTicks(1, { commands: [neutral()], sampleInput: true })).toThrow(
      /either commands or sampleInput/,
    );
  });

  it('exposes copies for rendering, events, and input clearing', () => {
    const state = harness();
    const bridge = createTestBridge(state.host);
    bridge.loadScenario('coop');

    bridge.render();
    expect(state.renders()).toBe(1);

    const events = bridge.events();
    expect(events.length).toBeGreaterThan(0);
    expect(bridge.events()).not.toBe(events);

    bridge.clearInput();
    expect(state.cleared()).toBe(true);
  });
});
