# Audio — issue 16 and issue 104

## Assets and replacement

Audio lives in `src/assets/audio/music/` and `src/assets/audio/sfx/`.
`src/audio/assets.ts` imports the supplied MP3/WAV files directly through Vite.
Do not replace these imports with root-relative runtime URLs. Existing build
configuration uses relative hosted paths and a high inline limit in single mode.
Production artifact inclusion and file:// playback still require release tests.

Stable sound IDs are mapped centrally. To replace a clip, replace its asset or
change its import. To add a sound, extend the ID union, asset mapping/list and
semantic mapping, then test the authoritative trigger. No generic event bus.
Filenames are `snake_case` and match the sound IDs by game-event prefix; no
numeric or version prefixes remain. Shared events have separate duplicate
files so each can be replaced later without changing the other.

| Event                                                           | File                   |
| --------------------------------------------------------------- | ---------------------- |
| Player shot emitted                                             | cannon_fire_player.wav |
| Enemy shot emitted                                              | cannon_fire_enemy.wav  |
| Wall reflection                                                 | wall_ricochet.wav      |
| Rubber bumper prop reflection                                   | bumper_boing.wav       |
| Bulwark front bumper deflection                                 | bulwark_deflect.wav    |
| Cork shell contact (including ambiguous termination)            | cork_bounce.wav        |
| Cork destroyed by shell or blast                                | cork_break.wav         |
| Non-reflecting permanent-wall shell contact                     | wall_hit_hard.wav      |
| Shell-vs-shell collision                                        | shell_collision.wav    |
| Nonlethal player damage (unreachable under #83 PR 3 1 HP)       | tank_hit_player.wav    |
| Player tank kill                                                | tank_pop_player.wav    |
| Nonlethal enemy damage (unreachable under #83 PR 3 1 HP)        | tank_hit_enemy.wav     |
| Enemy tank kill                                                 | tank_pop_enemy.wav     |
| Mine placed (player or Prankster)                               | mine_place.wav         |
| Mine fuse warning tick (repeats every 0.1 s in the last 0.35 s) | mine_arm_tick.wav      |
| Mine detonation                                                 | explosion_mine.wav     |
| Player Mortar landing                                           | explosion_mortar.wav   |
| Enemy Lobber landing                                            | explosion_lobber.wav   |
| Enemy telegraph / lock-on                                       | enemy_telegraph.wav    |
| Mortar charge start                                             | mortar_charge.wav      |
| Mortar charge canceled (command, driving, block, damage, clear) | mortar_cancel.wav      |
| Player Mortar launch                                            | mortar_launch.wav      |
| Player Mortar incoming whistle (0.35 s before landing)          | mortar_whistle.wav     |
| Enemy Lobber launch                                             | lobber_launch.wav      |
| Enemy Lobber incoming whistle (0.35 s before landing)           | lobber_whistle.wav     |
| Revive progress tick                                            | revive_tick.wav        |
| Campaign revive complete                                        | revive_complete.wav    |
| Horde wave-end revive                                           | wave_revive.wav        |
| Non-final campaign room cleared                                 | room_clear.wav         |
| Horde wave cleared                                              | wave_clear.wav         |
| Final completion only                                           | game_complete.wav      |
| Menu/dialog/pause/fullscreen/rotate-hint/tank-pick click        | ui_click.wav           |
| Room launch clunk                                               | ui_launch.wav          |
| Active gameplay music                                           | gameplay.mp3           |

Issue 104 moved the supplied clips out of `sfx/new_sounds/` into `sfx/` and
replaced the old respawn/disable/destroyed/wall-bounce clips.
`09_player_disabled.wav`, `10_player_respawn.wav`, `18_wall_bounce_v1.wav` and
`21_enemy_destroyed_v1.wav` were removed. Legacy numbered filenames were renamed
to semantic names: `05_wall_hit_soft.wav` to `shell_collision.wav`,
`06_wall_hit_hard.wav` to `wall_hit_hard.wav`, `08_player_hit_v1.wav` to
`tank_hit_player.wav`, `15_cannon_fire_player_v1.wav` to
`cannon_fire_player.wav`, `16_cannon_fire_enemy_v1.wav` to
`cannon_fire_enemy.wav`, and `20_enemy_hit_v1.wav` to `tank_hit_enemy.wav`.
`explosion_big.wav` was split into current-audio copies of `explosion_mine.wav`,
`explosion_mortar.wav` and `explosion_lobber.wav`. `wave_clear.wav`,
`wave_revive.wav`, `lobber_launch.wav` and `lobber_whistle.wav` are current-audio
copies of their campaign/player counterparts, so each shared event can be
replaced independently. Sound IDs were renamed to match the semantic filenames.

`room_clear.wav` and `game_complete.wav` remain intentional, independently
replaceable temporary cues. Defeat has no dedicated cue: no suitable clip was
supplied; it stays deferred with owner agreement. Lethal damage emits one
tank-pop cue; area blasts emit their own explosion cue separately. Under #83 PR 3
every tank has 1 HP, so `tankHitPlayer`/`tankHitEnemy` remain unreachable.

No sound plays merely for rejected fire, empty magazines or invulnerable damage.
Consecutive wall-bounce pitch scaling from issue 104 is not implemented; the
single `wall_ricochet.wav` clip is played at normal pitch.

## Simulation event contract

`stepWorld` returns fresh structured events for that call; callers consume each
batch once after every fixed step. Issue 104 added the events needed by the new
clips without changing combat rules:

- `terrain` now separates `bounce`, `wall`, `bumper`, `cork`, `corkBreak` and
  `shellCollision`.
- `enemy-telegraph` fires once when a sentry, roamer, bruiser or lobber starts
  its wind-up (including a bruiser bank plan).
- `arc` covers `charging`, `canceled`, `launched`, `whistle` (0.35 s before
  landing) and `landed` for both player Mortar arcs and enemy Lobber poms.
  Player and Lobber cues map from the event faction (`mortar_*` vs
  `lobber_*`, and `explosion_mortar` vs `explosion_lobber`).
- `mine` emits `laid` for both player and Prankster placement, repeats `warning`
  every `MINE.warnTick` (0.1 s) during the last 0.35 s of fuse, and `detonated`
  on blast.
- `revive` carries `action: 'tick' | 'complete'`; ticks fire every 0.25 s while
  reviving. Horde `wave-revive` has its own `wave_revive.wav` cue.
- A Mortar charge emits `canceled` for explicit cancel, driving, blocked fire,
  damage, and horde wave clear.
- UI cues call the audio session directly and do not go through simulation
  events. Fullscreen and rotate-hint dismiss buttons emit the same `uiClick` as
  dialog and pause buttons.

## Provenance

Owner-supplied assets. Creator, generation tool/source, licensing and attribution
terms have not been provided. No attribution or redistribution rights are inferred.
Resolve provenance before declaring redistribution/licensing complete.

## Playback and controls

Audio is application-owned and optional; failure never blocks gameplay. Eligible
keyboard/pointer interactions try activation; Enable audio provides an explicit
keyboard-accessible retry path for controller-only play or blocked activation.
Mute plus separate music/effects sliders are session-local. Audio-control keys
are isolated from gameplay input. Default levels (design choices, pending audible
mixing): music 20%, effects 70%, at most 16 concurrent effect voices.

Effects are decoded once on activation; cues before readiness are discarded,
never queued for later. Finished voices disconnect; oldest voices are stopped
when the cap is reached. Asset/playback diagnostics are bounded by distinct key.
Music loops only during active gameplay, pauses on pause/focus loss, and stops
on outcomes/menu/errors. Pause stops active gameplay effects; resume does not
queue cues. Room loads/retry/replay stop old voices and restart music; the launch
clunk is played after that reset. The short `uiClick` voice is preserved when
the same click resets or pauses the scene, so the click remains audible before
`uiLaunch` or the pause transition; dispose still stops it. Outcome cues fire
from committed outcomes, with defeat priority and no final-room double jingle.
Direct UI cues use the same readiness and mute gate as simulation cues.

## Verification status

Issue 104 changes were covered by focused unit tests, `npm run verify:fast`,
lint, typecheck and format. No audible listening, hardware or browser release
check has been run for the new clips. Real playtesting of mix balance, whistle
lead timing, telegraph clarity, UI click/launch levels and overlapping blasts
remains owner/NOT RUN.
