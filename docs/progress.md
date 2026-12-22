# Toybox Tanks — current progress

Updated: 2026-12-22

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Branch `feature/104-add-further-sounds` (Refs #104) adds the supplied sound
clips and wires them to gameplay events:

- Moved the 19 supplied WAVs from `src/assets/audio/sfx/new_sounds/` into
  `src/assets/audio/sfx/` and removed the replaced clips
  (`09_player_disabled.wav`, `10_player_respawn.wav`,
  `18_wall_bounce_v1.wav`, `21_enemy_destroyed_v1.wav`).
- Renamed legacy numbered files to semantic `snake_case` names matching sound
  IDs: `shell_collision.wav`, `wall_hit_hard.wav`, `tank_hit_player.wav`,
  `cannon_fire_player.wav`, `cannon_fire_enemy.wav`, `tank_hit_enemy.wav`.
- Split shared cues into independently replaceable duplicate files:
  `explosion_mine.wav`, `explosion_mortar.wav`, `explosion_lobber.wav`,
  `wave_clear.wav`, `wave_revive.wav`, `lobber_launch.wav`, `lobber_whistle.wav`.
- Extended `src/sim/types.ts` and authoritative sim emitters: distinct terrain
  events (`bumper`, `corkBreak`), `enemy-telegraph`, Mortar/Lobber `arc`
  `charging`/`canceled`/`whistle` actions, repeating mine fuse `warning`
  (`MINE.warnTick`), `revive` `tick`/`complete` actions (`src/config.ts`
  `reviveTickInterval`), Prankster mine `laid`, and Mortar cancel on silent
  charge discards (driving, blocked fire, damage, horde wave clear).
- Rewired `src/audio/events.ts` and `src/audio/assets.ts` to 33 sound IDs.
  Added UI clicks for fullscreen and rotate-hint dismiss; the short `uiClick`
  voice survives same-gesture reset/pause so launch/menu/pause clicks are audible.
- Updated `docs/audio.md`, audio/sim tests and `docs/progress.md`.

## Next action

Owner: listen/mix-check the new clips in a browser (separate explosion files,
wave clear/revive, telegraph, whistle lead, tank pops, UI click/launch), then
open/update the PR and run full `npm run verify` and browser suites.

## Open items

- Audible playback, mix balance, whistle timing, telegraph clarity and UI cue
  levels have **not** been checked; no browser/release suite has been run.
- Consecutive wall-bounce pitch scaling from #104 was not implemented; the
  single `wall_ricochet.wav` clip plays at normal pitch.
- Defeat still has no dedicated cue (no suitable clip supplied).
- No visual change, so no screenshot coverage update was needed.

## Verification

Local evidence on 2026-12-22 (working tree on
`feature/104-add-further-sounds`, based on `3fb35ba`; Node `24.11.0` /
npm `12.2.0`):

- Focused unit run (audio events/session/music/step integration, horde, mortar,
  mines) — exit 0 (7 files / 91 tests).
- `npm run verify:fast` — exit 0 (format, lint, typecheck, 62 files / 662 tests).
- Not run: `npm run maps:check`, `test:coverage`, full `npm run verify`,
  Playwright e2e/release/visual, `test:browsers`, hardware/audible checks.

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins `24.22.2` /
`11.19.1`). `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
See `docs/verification.md` and `AGENTS.md` for the durable procedure and
guardrails.
