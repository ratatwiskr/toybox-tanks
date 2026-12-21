import type { SimulationEvent } from '../sim/types';

export type SoundId =
  | 'playerFire'
  | 'enemyFire'
  | 'bounce'
  | 'softImpact'
  | 'hardImpact'
  | 'playerHit'
  | 'playerDisabled'
  | 'enemyHit'
  | 'enemyDestroyed'
  | 'roomClear'
  | 'gameComplete'
  | 'playerRespawn';

export function soundForEvent(event: SimulationEvent): SoundId | null {
  switch (event.type) {
    case 'shot':
      return event.faction === 'player' ? 'playerFire' : 'enemyFire';
    case 'terrain':
      return event.kind === 'bounce'
        ? 'bounce'
        : event.kind === 'cork' || event.kind === 'shellCollision'
          ? 'softImpact'
          : 'hardImpact';
    case 'damage':
      return event.faction === 'player'
        ? event.destroyed
          ? 'playerDisabled'
          : 'playerHit'
        : event.destroyed
          ? 'enemyDestroyed'
          : 'enemyHit';
    case 'bumper':
      return 'bounce';
    case 'mine':
    case 'arc':
    case 'revive':
      return null;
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
      return 'playerRespawn';
  }
}
