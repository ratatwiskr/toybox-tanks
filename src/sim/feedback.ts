import type { DecalType, EffectType, World } from './types';

const MAX_EVENTS = 7;
const MAX_DECALS = 48;

export function record(world: World, text: string): void {
  world.events.unshift(`${world.time.toFixed(2)}  ${text}`);
  world.events.length = Math.min(MAX_EVENTS, world.events.length);
}

export function poof(
  world: World,
  x: number,
  y: number,
  type: EffectType,
  angle?: number,
): void {
  const life =
    type === 'muzzle'
      ? 0.14
      : type === 'ricochet' || type === 'spark'
        ? 0.22
        : type === 'confetti'
          ? 0.7
          : type === 'jack'
            ? 0.6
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

export function addDecal(
  world: World,
  x: number,
  y: number,
  type: DecalType,
  scale = 1,
): void {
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
