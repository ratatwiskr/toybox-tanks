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

| Event                                                     | File                         |
| --------------------------------------------------------- | ---------------------------- |
| Player shot emitted                                       | 15_cannon_fire_player_v1.wav |
| Enemy shot emitted                                        | 16_cannon_fire_enemy_v1.wav  |
| Wall reflection                                           | wall_ricochet.wav            |
| Rubber bumper prop reflection                             | bumper_boing.wav             |
| Bulwark front bumper deflection                           | bulwark_deflect.wav          |
| Cork shell contact (including ambiguous termination)      | cork_bounce.wav              |
| Cork destroyed by shell or blast                          | cork_break.wav               |
| Non-reflecting permanent-wall shell contact               | 06_wall_hit_hard.wav         |
| Shell-vs-shell collision                                  | 05_wall_hit_soft.wav         |
| Nonlethal player damage (unreachable under #83 PR 3 1 HP) | 08_player_hit_v1.wav         |
| Player tank kill                                          | tank_pop_player.wav          |
| Nonlethal enemy damage (unreachable under #83 PR 3 1 HP)  | 20_enemy_hit_v1.wav          |
| Enemy tank kill                                           | tank_pop_enemy.wav           |
| Mine placed                                               | mine_place.wav               |
| Mine fuse warning tick                                    | mine_arm_tick.wav            |
| Mine or Mortar arc blast                                  | explosion_big.wav            |
| Enemy telegraph / lock-on                                 | enemy_telegraph.wav          |
| Mortar charge start                                       | mortar_charge.wav            |
| Mortar charge canceled                                    | mortar_cancel.wav            |
| Mortar or Lobber launch                                   | mortar_launch.wav            |
| Incoming lob whistle before impact                        | mortar_whistle.wav           |
| Revive progress tick                                      | revive_tick.wav              |
| Revive complete (campaign or horde wave revive)           | revive_complete.wav          |
| Non-final room cleared                                    | room_clear.wav               |
| Final completion only                                     | game_complete.wav            |
| Menu/button click and tank-swap click                     | ui_click.wav                 |
| Room launch clunk                                         | ui_launch.wav                |
| Active gameplay music                                     | gameplay.mp3                 |

Issue 104 moved the supplied clips out of `sfx/new_sounds/` into `sfx/` and
replaced the old respawn/disable/destroyed/wall-bounce clips. `09_player_disabled.wav`,
`10_player_respawn.wav`, `18_wall_bounce_v1.wav` and `21_enemy_destroyed_v1.wav`
were removed. `05_wall_hit_soft.wav` remains as the shell-collision cue only.
The old `bounce`, `playerDisabled`, `enemyDestroyed` and `playerRespawn` sound
IDs were renamed to `wallRicochet`, `tankPopPlayer`, `tankPopEnemy` and
`reviveComplete`.

`room_clear.wav` and `game_complete.wav` remain intentional, independently
replaceable temporary cues. Defeat has no dedicated cue: no suitable clip was
supplied; it stays deferred with owner agreement. Lethal damage emits one
tank-pop cue; area blasts emit `explosion_big.wav` separately. Under #83 PR 3
every tank has 1 HP, so `playerHit`/`enemyHit` remain unreachable.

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
- `mine` emits `warning` once when a fuse crosses the warning window.
- `revive` carries `action: 'tick' | 'complete'`; ticks fire every 0.25 s while
  reviving, and `wave-revive` maps to the same `reviveComplete` cue.
- UI cues call the audio session directly and do not go through simulation
  events.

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
on outcomes/menu/errors. Pause stops active effects; resume does not queue cues.
Room loads/retry/replay stop old voices and restart music; the launch clunk is
played after that reset. Outcome cues fire from committed outcomes, with defeat
priority and no final-room double jingle. Direct UI cues use the same readiness
and mute gate as simulation cues.

## Verification status

Issue 104 changes were covered by focused unit tests, `npm run verify:fast`,
lint, typecheck and format. No audible listening, hardware or browser release
check has been run for the new clips. Real playtesting of mix balance, whistle
lead timing, telegraph clarity, UI click/launch levels and overlapping blasts
remains owner/NOT RUN.
