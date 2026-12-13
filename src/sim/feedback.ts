import type { DecalType, EffectType, World } from './types';

const MAX_EVENTS = 7;
const MAX_DECALS = 48;

export function record(world: World, text: string): void {
  world.events.unshift(`${world.time.toFixed(2)}  ${text}`);
  world.events.length = Math.min(MAX_EVENTS, world.events.length);
}

export function poof(world: World, x: number, y: number, type: EffectType, angle?: number): void {
  const life =
    type === 'muzzle'
      ? 0.14
      : type === 'ricochet' || type === 'spark' || type === 'shell-cancel'
        ? 0.22
        : 0.52;
  world.effects.push({
    x,
    y,
    type,
    age: 0,
    life,
    seed: world.effects.length * 1.7 + world.time,
    ...(angle === undefined ? {} : { angle }),
  });
}

// Back-to-front so the hot flash briefly tops the fire, debris and smoke.
const EXPLOSION_LAYERS = [
  { type: 'explosion-smoke', life: 0.72, age: 0.04 },
  { type: 'explosion-debris', life: 0.5, age: 0.02 },
  { type: 'explosion', life: 0.38, age: 0 },
  { type: 'explosion-flash', life: 0.16, age: 0 },
] as const satisfies readonly { type: EffectType; life: number; age: number }[];

export function spawnExplosion(world: World, x: number, y: number): void {
  for (const layer of EXPLOSION_LAYERS) {
    world.effects.push({
      x,
      y,
      type: layer.type,
      age: layer.age,
      life: layer.life,
      seed: world.effects.length * 1.7 + world.time,
    });
  }
}

export function addDecal(world: World, x: number, y: number, type: DecalType, scale = 1): void {
  world.decals.push({
    x,
    y,
    type,
    angle: world.decals.length * 1.37 + world.time,
    scale,
  });
  if (world.decals.length > MAX_DECALS) {
    world.decals.shift();
  }
}
