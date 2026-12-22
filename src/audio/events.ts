import type { SimulationEvent } from '../sim/types';

export type SoundId =
  | 'playerFire'
  | 'enemyFire'
  | 'wallRicochet'
  | 'bumperBoing'
  | 'softImpact'
  | 'hardImpact'
  | 'corkBounce'
  | 'corkBreak'
  | 'bulwarkDeflect'
  | 'playerHit'
  | 'enemyHit'
  | 'tankPopPlayer'
  | 'tankPopEnemy'
  | 'explosionBig'
  | 'enemyTelegraph'
  | 'minePlace'
  | 'mineArmTick'
  | 'mortarCharge'
  | 'mortarCancel'
  | 'mortarLaunch'
  | 'mortarWhistle'
  | 'reviveTick'
  | 'reviveComplete'
  | 'roomClear'
  | 'gameComplete'
  | 'uiClick'
  | 'uiLaunch';

type TerrainKind = Extract<SimulationEvent, { type: 'terrain' }>['kind'];

const TERRAIN_SOUNDS: Readonly<Record<TerrainKind, SoundId>> = {
  bounce: 'wallRicochet',
  wall: 'hardImpact',
  bumper: 'bumperBoing',
  cork: 'corkBounce',
  corkBreak: 'corkBreak',
  shellCollision: 'softImpact',
};

export function soundForEvent(event: SimulationEvent): SoundId | null {
  switch (event.type) {
    case 'shot':
      return event.faction === 'player' ? 'playerFire' : 'enemyFire';
    case 'terrain':
      return TERRAIN_SOUNDS[event.kind];
    case 'damage':
      return event.faction === 'player'
        ? event.destroyed
          ? 'tankPopPlayer'
          : 'playerHit'
        : event.destroyed
          ? 'tankPopEnemy'
          : 'enemyHit';
    case 'bumper':
      return 'bulwarkDeflect';
    case 'mine':
      return event.action === 'laid'
        ? 'minePlace'
        : event.action === 'warning'
          ? 'mineArmTick'
          : 'explosionBig';
    case 'arc':
      return event.action === 'charging'
        ? 'mortarCharge'
        : event.action === 'canceled'
          ? 'mortarCancel'
          : event.action === 'launched'
            ? 'mortarLaunch'
            : event.action === 'whistle'
              ? 'mortarWhistle'
              : 'explosionBig';
    case 'revive':
      return event.action === 'tick' ? 'reviveTick' : 'reviveComplete';
    case 'enemy-telegraph':
      return 'enemyTelegraph';
    case 'outcome':
      return event.state === 'completed'
        ? 'gameComplete'
        : event.state === 'cleared'
          ? 'roomClear'
          : null;
    case 'gate-warning':
    case 'wave-start':
      return null;
    case 'wave-clear':
      return 'roomClear';
    case 'wave-revive':
      return 'reviveComplete';
  }
}
