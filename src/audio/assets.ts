import music from '../assets/audio/music/gameplay.mp3?url';
import cannonFirePlayer from '../assets/audio/sfx/cannon_fire_player.wav?url';
import cannonFireEnemy from '../assets/audio/sfx/cannon_fire_enemy.wav?url';
import wallRicochet from '../assets/audio/sfx/wall_ricochet.wav?url';
import bumperBoing from '../assets/audio/sfx/bumper_boing.wav?url';
import wallHitHard from '../assets/audio/sfx/wall_hit_hard.wav?url';
import shellCollision from '../assets/audio/sfx/shell_collision.wav?url';
import corkBounce from '../assets/audio/sfx/cork_bounce.wav?url';
import corkBreak from '../assets/audio/sfx/cork_break.wav?url';
import bulwarkDeflect from '../assets/audio/sfx/bulwark_deflect.wav?url';
import tankHitPlayer from '../assets/audio/sfx/tank_hit_player.wav?url';
import tankHitEnemy from '../assets/audio/sfx/tank_hit_enemy.wav?url';
import tankPopPlayer from '../assets/audio/sfx/tank_pop_player.wav?url';
import tankPopEnemy from '../assets/audio/sfx/tank_pop_enemy.wav?url';
import explosionMine from '../assets/audio/sfx/explosion_mine.wav?url';
import explosionMortar from '../assets/audio/sfx/explosion_mortar.wav?url';
import explosionLobber from '../assets/audio/sfx/explosion_lobber.wav?url';
import enemyTelegraph from '../assets/audio/sfx/enemy_telegraph.wav?url';
import minePlace from '../assets/audio/sfx/mine_place.wav?url';
import mineArmTick from '../assets/audio/sfx/mine_arm_tick.wav?url';
import mortarCharge from '../assets/audio/sfx/mortar_charge.wav?url';
import mortarCancel from '../assets/audio/sfx/mortar_cancel.wav?url';
import mortarLaunch from '../assets/audio/sfx/mortar_launch.wav?url';
import mortarWhistle from '../assets/audio/sfx/mortar_whistle.wav?url';
import lobberLaunch from '../assets/audio/sfx/lobber_launch.wav?url';
import lobberWhistle from '../assets/audio/sfx/lobber_whistle.wav?url';
import reviveTick from '../assets/audio/sfx/revive_tick.wav?url';
import reviveComplete from '../assets/audio/sfx/revive_complete.wav?url';
import waveRevive from '../assets/audio/sfx/wave_revive.wav?url';
import roomClear from '../assets/audio/sfx/room_clear.wav?url';
import waveClear from '../assets/audio/sfx/wave_clear.wav?url';
import gameComplete from '../assets/audio/sfx/game_complete.wav?url';
import uiClick from '../assets/audio/sfx/ui_click.wav?url';
import uiLaunch from '../assets/audio/sfx/ui_launch.wav?url';
import type { SoundId } from './events';

export const MUSIC_URL = music;
export const SOUND_URLS: Readonly<Record<SoundId, string>> = {
  cannonFirePlayer,
  cannonFireEnemy,
  wallRicochet,
  bumperBoing,
  wallHitHard,
  shellCollision,
  corkBounce,
  corkBreak,
  bulwarkDeflect,
  tankHitPlayer,
  tankHitEnemy,
  tankPopPlayer,
  tankPopEnemy,
  explosionMine,
  explosionMortar,
  explosionLobber,
  enemyTelegraph,
  minePlace,
  mineArmTick,
  mortarCharge,
  mortarCancel,
  mortarLaunch,
  mortarWhistle,
  lobberLaunch,
  lobberWhistle,
  reviveTick,
  reviveComplete,
  waveRevive,
  roomClear,
  waveClear,
  gameComplete,
  uiClick,
  uiLaunch,
};

export const SOUND_IDS: readonly SoundId[] = [
  'cannonFirePlayer',
  'cannonFireEnemy',
  'wallRicochet',
  'bumperBoing',
  'wallHitHard',
  'shellCollision',
  'corkBounce',
  'corkBreak',
  'bulwarkDeflect',
  'tankHitPlayer',
  'tankHitEnemy',
  'tankPopPlayer',
  'tankPopEnemy',
  'explosionMine',
  'explosionMortar',
  'explosionLobber',
  'enemyTelegraph',
  'minePlace',
  'mineArmTick',
  'mortarCharge',
  'mortarCancel',
  'mortarLaunch',
  'mortarWhistle',
  'lobberLaunch',
  'lobberWhistle',
  'reviveTick',
  'reviveComplete',
  'waveRevive',
  'roomClear',
  'waveClear',
  'gameComplete',
  'uiClick',
  'uiLaunch',
];
