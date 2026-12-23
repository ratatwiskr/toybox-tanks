import { record } from './feedback';
import { cellOf, passable } from './nav';
import { nextRandom } from './rng';
import type {
  EnemyKind,
  Gate,
  HordeSpawn,
  HordeState,
  SimulationEvent,
  Tank,
  World,
} from './types';

export const HORDE = {
  intermission: 3,
  telegraph: 2,
  activeCap: 13,
  maxQueue: 24,
  firstSpawnDelay: 0.4,
  spawnWaitMax: 2,
  entryClearance: 14,
} as const;

export interface WaveGroup {
  readonly kind: EnemyKind;
  readonly count: number;
}

export type HordeSpawnFactory = (world: World, kind: EnemyKind, gate: Gate, id: string) => Tank;

function clamp(value: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, value));
}

export function emptyKillsByKind(): Record<EnemyKind, number> {
  return { sentry: 0, roamer: 0, bruiser: 0, lobber: 0, prankster: 0 };
}

export function createHordeStats(): HordeState['stats'] {
  return {
    wavesReached: 1,
    wavesCleared: 0,
    enemiesDestroyed: 0,
    playerDowns: 0,
    waveRevives: 0,
    time: 0,
    killsByKind: emptyKillsByKind(),
    playerKills: [0, 0],
    downsByPlayer: [0, 0],
  };
}

export function createHordeState(): HordeState {
  return {
    phase: 'intermission',
    wave: 1,
    intermissionLeft: HORDE.intermission,
    telegraphLeft: 0,
    activeGates: [],
    queue: [],
    waveEnemyIds: [],
    spawned: 0,
    alive: 0,
    destroyed: 0,
    spawnWait: 0,
    stats: createHordeStats(),
  };
}

export function gateCountForWave(wave: number): number {
  if (wave >= 10) return 4;
  if (wave >= 7) return 3;
  return 2;
}

// Composition escalates through count, unlocks, and mixed pressure only. Every
// kind stays at 1 HP from ADR 0006.
export function waveComposition(wave: number): readonly WaveGroup[] {
  const safeWave = Math.max(1, Math.floor(wave));
  const groups: WaveGroup[] = [];
  const roamers =
    safeWave <= 1 ? 3 : safeWave === 2 ? 4 : Math.min(8, 4 + Math.floor((safeWave - 1) / 2));
  groups.push({ kind: 'roamer', count: roamers });
  if (safeWave >= 3) {
    groups.push({ kind: 'sentry', count: Math.min(4, 1 + Math.floor((safeWave - 3) / 3)) });
    groups.push({ kind: 'bruiser', count: Math.min(3, 1 + Math.floor((safeWave - 3) / 4)) });
  }
  if (safeWave >= 5) {
    groups.push({ kind: 'lobber', count: Math.min(3, 1 + Math.floor((safeWave - 5) / 4)) });
  }
  if (safeWave >= 7) {
    groups.push({ kind: 'prankster', count: Math.min(3, 1 + Math.floor((safeWave - 7) / 4)) });
  }

  let total = 0;
  const bounded: WaveGroup[] = [];
  for (const group of groups) {
    const remaining = Math.max(0, HORDE.maxQueue - total);
    if (remaining === 0) break;
    const count = Math.min(group.count, remaining);
    if (count > 0) {
      bounded.push({ kind: group.kind, count });
      total += count;
    }
  }
  return bounded;
}

function spawnCadence(wave: number): number {
  if (wave <= 2) return 1.4;
  if (wave <= 4) return 1.15;
  if (wave <= 6) return 0.9;
  if (wave <= 9) return 0.7;
  return 0.5;
}

function mixedKinds(wave: number): EnemyKind[] {
  const groups = waveComposition(wave).map((group) => ({
    kind: group.kind,
    left: group.count,
  }));
  const kinds: EnemyKind[] = [];
  let added = true;
  while (added) {
    added = false;
    for (const group of groups) {
      if (group.left > 0) {
        kinds.push(group.kind);
        group.left -= 1;
        added = true;
      }
    }
  }
  return kinds;
}

export function planHordeWave(
  world: World,
  wave: number,
): {
  readonly gates: string[];
  readonly queue: HordeSpawn[];
} {
  const available = world.gates.map((gate) => gate.id);
  if (available.length === 0) {
    return { gates: [], queue: [] };
  }
  let gateCount = Math.min(available.length, gateCountForWave(wave));
  if (wave >= 10 && available.length >= 4) {
    // Late waves vary between three-gate pushes and full four-gate pressure.
    gateCount = wave % 2 === 0 ? 4 : 3;
  }
  const remaining = [...available];
  const picked = new Set<string>();
  for (let index = 0; index < gateCount; index += 1) {
    const pickIndex = clamp(
      Math.floor(nextRandom(world) * remaining.length),
      0,
      remaining.length - 1,
    );
    const pickedId = remaining.splice(pickIndex, 1)[0];
    if (pickedId !== undefined) picked.add(pickedId);
  }
  const active = available.filter((id) => picked.has(id));
  const activeGates = active.length > 0 ? active : [available[0] ?? ''];

  const kinds = mixedKinds(wave);
  const cadence = spawnCadence(wave);
  const gateTotal = activeGates.length;
  const queue: HordeSpawn[] = kinds.map((kind, index) => {
    const batch = Math.floor(index / gateTotal);
    const slot = index % gateTotal;
    // Round-robin gates so each short burst starts from a different spawn point
    // and consecutive batches rotate across the active gates.
    const gateId = activeGates[(slot + batch) % gateTotal] ?? activeGates[0] ?? '';
    let delay: number;
    if (index === 0) {
      delay = HORDE.firstSpawnDelay;
    } else if (slot !== 0) {
      delay = 0.18;
    } else {
      const jitter = (nextRandom(world) * 2 - 1) * 0.12;
      delay = Math.max(0.15, cadence + jitter);
    }
    return { kind, gateId, delay };
  });

  return { gates: activeGates, queue };
}

function livingWaveEnemies(world: World): number {
  const horde = world.horde;
  if (horde === null) return 0;
  let alive = 0;
  for (const id of horde.waveEnemyIds) {
    const enemy = world.enemies.find((tank) => tank.id === id);
    if (enemy !== undefined && enemy.alive) alive += 1;
  }
  return alive;
}

function gateById(world: World, gateId: string): Gate | undefined {
  return world.gates.find((gate) => gate.id === gateId);
}

function entryOccupied(world: World, gate: Gate): boolean {
  return [...world.players, ...world.enemies].some(
    (tank) =>
      tank.alive &&
      Math.hypot(tank.x - gate.entryX, tank.y - gate.entryY) < tank.r + HORDE.entryClearance,
  );
}

function entryPassable(world: World, gate: Gate): boolean {
  return passable(world, cellOf(gate.entryX, gate.entryY));
}

function chooseSpawnGate(world: World, assignedId: string, forceOccupied: boolean): Gate | null {
  const horde = world.horde;
  if (horde === null) return null;
  const active = horde.activeGates
    .map((id) => gateById(world, id))
    .filter((gate): gate is Gate => gate !== undefined);
  const ordered = [...active];
  const start = ordered.findIndex((gate) => gate.id === assignedId);
  const rotated = start >= 0 ? [...ordered.slice(start), ...ordered.slice(0, start)] : ordered;
  const preferred = rotated.length > 0 ? rotated : world.gates;
  for (const gate of preferred) {
    if (entryPassable(world, gate) && (forceOccupied || !entryOccupied(world, gate))) {
      return gate;
    }
  }
  return null;
}

export function advanceHordeDirector(
  world: World,
  dt: number,
  events?: SimulationEvent[],
  spawnEnemy?: HordeSpawnFactory,
): void {
  if (world.runKind !== 'horde' || world.horde === null) return;
  const horde = world.horde;
  horde.stats.time += dt;
  horde.stats.wavesReached = Math.max(horde.stats.wavesReached, horde.wave);
  horde.alive = livingWaveEnemies(world);

  if (horde.phase === 'intermission') {
    horde.intermissionLeft = Math.max(0, horde.intermissionLeft - dt);
    if (horde.intermissionLeft <= 0) {
      const plan = planHordeWave(world, horde.wave);
      horde.activeGates = plan.gates;
      horde.queue = plan.queue;
      horde.waveEnemyIds = [];
      horde.spawned = 0;
      horde.alive = 0;
      horde.destroyed = 0;
      horde.spawnWait = 0;
      horde.phase = 'gate-telegraph';
      horde.telegraphLeft = HORDE.telegraph;
      events?.push({ type: 'gate-warning', wave: horde.wave });
      record(world, `Wave ${String(horde.wave)} gates warning`);
    }
    return;
  }

  if (horde.phase === 'gate-telegraph') {
    horde.telegraphLeft = Math.max(0, horde.telegraphLeft - dt);
    if (horde.telegraphLeft <= 0) {
      horde.phase = 'spawning';
      events?.push({ type: 'wave-start', wave: horde.wave });
      record(world, `Wave ${String(horde.wave)} started`);
    }
  }

  if (horde.phase !== 'spawning' && horde.phase !== 'fighting') {
    return;
  }

  const front = horde.queue[0];
  if (front === undefined) {
    horde.phase = 'fighting';
    return;
  }

  front.delay = Math.max(0, front.delay - dt);
  if (front.delay > 0) {
    return;
  }
  if (horde.alive >= HORDE.activeCap) {
    return;
  }
  if (spawnEnemy === undefined) {
    return;
  }

  let gate = chooseSpawnGate(world, front.gateId, false);
  if (gate === null) {
    horde.spawnWait += dt;
    if (horde.spawnWait >= HORDE.spawnWaitMax) {
      gate = chooseSpawnGate(world, front.gateId, true);
      if (gate === null) {
        return;
      }
      horde.spawnWait = 0;
    } else {
      return;
    }
  } else {
    horde.spawnWait = 0;
  }

  horde.queue.shift();
  horde.spawned += 1;
  const id = `h${String(horde.wave)}-${String(horde.spawned)}`;
  const enemy = spawnEnemy(world, front.kind, gate, id);
  horde.waveEnemyIds.push(enemy.id);
  horde.alive = livingWaveEnemies(world);
  if (horde.queue.length === 0) {
    horde.phase = 'fighting';
  }
}

export function recordHordeDamage(world: World, tank: Tank, ownerId?: string): void {
  const horde = world.horde;
  if (world.runKind !== 'horde' || horde === null) return;
  if (tank.faction === 'player') {
    horde.stats.playerDowns += 1;
    const downedIndex = world.players.findIndex((player) => player.id === tank.id);
    if (downedIndex === 0 || downedIndex === 1) {
      horde.stats.downsByPlayer[downedIndex] += 1;
    }
    return;
  }
  horde.stats.enemiesDestroyed += 1;
  if (tank.kind !== null) {
    horde.stats.killsByKind[tank.kind] += 1;
  }
  if (ownerId !== undefined) {
    const killerIndex = world.players.findIndex((player) => player.id === ownerId);
    if (killerIndex === 0 || killerIndex === 1) {
      horde.stats.playerKills[killerIndex] += 1;
    }
  }
  if (horde.waveEnemyIds.includes(tank.id)) {
    horde.destroyed += 1;
    horde.alive = livingWaveEnemies(world);
  }
}

export function isHordeWaveComplete(world: World): boolean {
  if (world.runKind !== 'horde' || world.horde === null) return false;
  const horde = world.horde;
  if (horde.phase !== 'spawning' && horde.phase !== 'fighting') return false;
  if (horde.queue.length > 0) return false;
  return livingWaveEnemies(world) === 0;
}

export function hordeAliveCount(world: World): number {
  return livingWaveEnemies(world);
}
