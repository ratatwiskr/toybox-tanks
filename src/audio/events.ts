import type { SimulationEvent } from '../sim/types';

export type SoundId =
  | 'cannonFirePlayer'
  | 'cannonFireEnemy'
  | 'wallRicochet'
  | 'bumperBoing'
  | 'wallHitHard'
  | 'shellCollision'
  | 'corkBounce'
  | 'corkBreak'
  | 'bulwarkDeflect'
  | 'tankHitPlayer'
  | 'tankHitEnemy'
  | 'tankPopPlayer'
  | 'tankPopEnemy'
  | 'explosionMine'
  | 'explosionMortar'
  | 'explosionLobber'
  | 'enemyTelegraph'
  | 'minePlace'
  | 'mineArmTick'
  | 'mortarCharge'
  | 'mortarCancel'
  | 'mortarLaunch'
  | 'mortarWhistle'
  | 'lobberLaunch'
  | 'lobberWhistle'
  | 'reviveTick'
  | 'reviveComplete'
  | 'waveRevive'
  | 'roomClear'
  | 'waveClear'
  | 'gameComplete'
  | 'uiClick'
  | 'uiLaunch';

type TerrainKind = Extract<SimulationEvent, { type: 'terrain' }>['kind'];

const TERRAIN_SOUNDS: Readonly<Record<TerrainKind, SoundId>> = {
  bounce: 'wallRicochet',
  wall: 'wallHitHard',
  bumper: 'bumperBoing',
  cork: 'corkBounce',
  corkBreak: 'corkBreak',
  shellCollision: 'shellCollision',
};

export function soundForEvent(event: SimulationEvent): SoundId | null {
  switch (event.type) {
    case 'shot':
      return event.faction === 'player' ? 'cannonFirePlayer' : 'cannonFireEnemy';
    case 'terrain':
      return TERRAIN_SOUNDS[event.kind];
    case 'damage':
      return event.faction === 'player'
        ? event.destroyed
          ? 'tankPopPlayer'
          : 'tankHitPlayer'
        : event.destroyed
          ? 'tankPopEnemy'
          : 'tankHitEnemy';
    case 'bumper':
      return 'bulwarkDeflect';
    case 'mine':
      return event.action === 'laid'
        ? 'minePlace'
        : event.action === 'warning'
          ? 'mineArmTick'
          : 'explosionMine';
    case 'arc':
      if (event.action === 'charging') return 'mortarCharge';
      if (event.action === 'canceled') return 'mortarCancel';
      if (event.action === 'launched') {
        return event.faction === 'player' ? 'mortarLaunch' : 'lobberLaunch';
      }
      if (event.action === 'whistle') {
        return event.faction === 'player' ? 'mortarWhistle' : 'lobberWhistle';
      }
      return event.faction === 'player' ? 'explosionMortar' : 'explosionLobber';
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
      return 'waveClear';
    case 'wave-revive':
      return 'waveRevive';
  }
}
