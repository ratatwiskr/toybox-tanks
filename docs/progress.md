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
- Extended `src/sim/types.ts` and authoritative sim emitters: distinct terrain
  events (`bumper`, `corkBreak`), `enemy-telegraph`, Mortar/Lobber `arc`
  `charging`/`canceled`/`whistle` actions, mine fuse `warning`, and `revive`
  `tick`/`complete` actions (`src/config.ts` `reviveTickInterval`).
- Rewired `src/audio/events.ts` and `src/audio/assets.ts` to 27 sound IDs,
  including separate wall ricochet, rubber bumper boing, Bulwark deflect, cork
  bounce/break, tank pops, big blast, mine, Mortar, revive and UI cues.
- Added `AudioSession.play()` for direct UI cues (`ui_click.wav` on dialog and
  pause buttons, `ui_launch.wav` on room launch). Updated audio tests and
  `docs/audio.md`.

## Next action

Owner: listen/mix-check the new clips in a browser (telegraph, whistle lead,
tank pops, overlapping blasts, UI click/launch), then open/update the PR and
run full `npm run verify` and browser suites.

## Open items

- Audible playback, mix balance, whistle timing, telegraph clarity and UI cue
  levels have **not** been checked; no browser/release suite has been run.
- Consecutive wall-bounce pitch scaling from #104 was not implemented; the
  single `wall_ricochet.wav` clip plays at normal pitch.
- Defeat still has no dedicated cue (no suitable clip supplied).
- No visual change, so no screenshot coverage update was needed.

## Verification

Local evidence on 2026-12-22 (working tree on
`feature/104-add-further-sounds`, parent `2ae482f`; Node `24.11.0` /
npm `12.2.0`):

- Focused unit run (audio, horde, mines, revive, cork, mortar, poms, enemies,
  bulwark, combat) — exit 0 (13 files / 191 tests).
- `npm run verify:fast` — exit 0 (format, lint, typecheck, 62 files / 659 tests).
- Not run: `npm run maps:check`, `test:coverage`, full `npm run verify`,
  Playwright e2e/release/visual, `test:browsers`, hardware/audible checks.

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins `24.22.2` /
`11.19.1`). `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
See `docs/verification.md` and `AGENTS.md` for the durable procedure and
guardrails.
