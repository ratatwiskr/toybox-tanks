import music from '../assets/audio/music/gameplay.mp3?url';
import softImpact from '../assets/audio/sfx/05_wall_hit_soft.wav?url';
import hardImpact from '../assets/audio/sfx/06_wall_hit_hard.wav?url';
import playerHit from '../assets/audio/sfx/08_player_hit_v1.wav?url';
import playerFire from '../assets/audio/sfx/15_cannon_fire_player_v1.wav?url';
import enemyFire from '../assets/audio/sfx/16_cannon_fire_enemy_v1.wav?url';
import enemyHit from '../assets/audio/sfx/20_enemy_hit_v1.wav?url';
import wallRicochet from '../assets/audio/sfx/wall_ricochet.wav?url';
import bumperBoing from '../assets/audio/sfx/bumper_boing.wav?url';
import corkBounce from '../assets/audio/sfx/cork_bounce.wav?url';
import corkBreak from '../assets/audio/sfx/cork_break.wav?url';
import bulwarkDeflect from '../assets/audio/sfx/bulwark_deflect.wav?url';
import tankPopPlayer from '../assets/audio/sfx/tank_pop_player.wav?url';
import tankPopEnemy from '../assets/audio/sfx/tank_pop_enemy.wav?url';
import explosionBig from '../assets/audio/sfx/explosion_big.wav?url';
import enemyTelegraph from '../assets/audio/sfx/enemy_telegraph.wav?url';
import minePlace from '../assets/audio/sfx/mine_place.wav?url';
import mineArmTick from '../assets/audio/sfx/mine_arm_tick.wav?url';
import mortarCharge from '../assets/audio/sfx/mortar_charge.wav?url';
import mortarCancel from '../assets/audio/sfx/mortar_cancel.wav?url';
import mortarLaunch from '../assets/audio/sfx/mortar_launch.wav?url';
import mortarWhistle from '../assets/audio/sfx/mortar_whistle.wav?url';
import reviveTick from '../assets/audio/sfx/revive_tick.wav?url';
import reviveComplete from '../assets/audio/sfx/revive_complete.wav?url';
import roomClear from '../assets/audio/sfx/room_clear.wav?url';
import gameComplete from '../assets/audio/sfx/game_complete.wav?url';
import uiClick from '../assets/audio/sfx/ui_click.wav?url';
import uiLaunch from '../assets/audio/sfx/ui_launch.wav?url';
import type { SoundId } from './events';

export const MUSIC_URL = music;
export const SOUND_URLS: Readonly<Record<SoundId, string>> = {
  playerFire,
  enemyFire,
  wallRicochet,
  bumperBoing,
  softImpact,
  hardImpact,
  corkBounce,
  corkBreak,
  bulwarkDeflect,
  playerHit,
  enemyHit,
  tankPopPlayer,
  tankPopEnemy,
  explosionBig,
  enemyTelegraph,
  minePlace,
  mineArmTick,
  mortarCharge,
  mortarCancel,
  mortarLaunch,
  mortarWhistle,
  reviveTick,
  reviveComplete,
  roomClear,
  gameComplete,
  uiClick,
  uiLaunch,
};

export const SOUND_IDS: readonly SoundId[] = [
  'playerFire',
  'enemyFire',
  'wallRicochet',
  'bumperBoing',
  'softImpact',
  'hardImpact',
  'corkBounce',
  'corkBreak',
  'bulwarkDeflect',
  'playerHit',
  'enemyHit',
  'tankPopPlayer',
  'tankPopEnemy',
  'explosionBig',
  'enemyTelegraph',
  'minePlace',
  'mineArmTick',
  'mortarCharge',
  'mortarCancel',
  'mortarLaunch',
  'mortarWhistle',
  'reviveTick',
  'reviveComplete',
  'roomClear',
  'gameComplete',
  'uiClick',
  'uiLaunch',
];
