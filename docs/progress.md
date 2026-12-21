# Toybox Tanks — current progress

Updated: 2026-12-21

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

PR #106 is open for issue #103 (Fixes and improvements) on branch
`feature/103-polish-consistency` (head `e3e37c5`, based on `main` at `88b564e`).
All #103 slices are implemented locally.

- §2B: Room 17 (Corner Shark) hint now matches the one-hit rules.
- §2C: Striker uses `mineStock: 1`; laying a mine sets `player.mines` to 0 and
  the mine slot recharges after the active mine is gone. HUD pips and the tank
  card match actual availability.
- §2D: Downed co-op players show a subtle dashed 36 px revive pickup range ring.
- §2E: Gamepad B and LT cancel a charged Mortar lob through optional
  `Command.cancel`; `syncHoldFireMode()` is unchanged.
- §3.2: Each player gets `AIM_LINE_SHOTS = 3` dashed aim-guide shots per room;
  the counter resets on new world/restart, and `wallBounces === 0` still hides
  wall-bounce previews.
- §4: Map validation now errors when an enemy is unreachable with intact cork
  treated as solid. Non-cork doorways were opened in Cork Keep, The Fortress,
  Spiral, Double Bunker, and The Gauntlet. All 20 rooms are valid.
- §5: Rubber bumper prop (`O`, SVG `prop-bumper`) reflects shells at 100%
  without spending wall bounces, caps consecutive bumper hits, resets the
  consecutive count on a wall bounce, blocks movement/sight, renders a brief
  squash/flash, and is placed as a placeholder in Block Party and Crossfire
  Alley.

## Next action

Owner: push `e3e37c5` and rerun the `verify` workflow on PR #106. CI run
50810600290 failed in `verify` because `tests/e2e/smoke.spec.ts` still expected
two Striker mine pips; `e3e37c5` fixes that and makes terrain loading share the
validator helper. Browser/visual checks and appearance review below still need
scheduling or an explicit waiver.

## Open items

- Local Playwright Chromium runs fail in this sandbox with
  `GPU process isn't usable. Goodbye.`; thus the updated smoke spec, full
  `npm run verify`, `test:browsers`, and `test:release` were not run locally on
  `e3e37c5`.
- The visual catalogue (`docs/visual-catalogue/current/`) was not refreshed and
  visible changes (revive ring, aim-guide hide after three shots, bumper
  squash/flash, gamepad cancel feel) were not reviewed in a browser.
- Deliberate fixture change: the Cork Keep (room 4) golden replay trace in
  `tests/fixtures/pr4-striker-replay.json` was re-baselined after opening the
  non-cork doorway; rooms 0, 8, and 18 are unchanged.
- Existing map warnings remain 40 (spawn line-of-sight and cork-only warnings);
  there are no validation errors.

## Verification

Local evidence on 2026-12-21 (`e3e37c5`):

- `npm run verify:fast` — exit 0 (format, lint, typecheck, unit: 60 files / 609
  tests).
- `npm run maps:check` — exit 0 (`20 rooms checked: 0 invalid, 40 warnings.`).
- `npm run test:coverage` — exit 0 (60 files / 609 tests; simulation coverage
  thresholds pass).
- Earlier implementation evidence on `5c4b467`: `npm run build` exit 0 (hosted,
  single-file, test, and context builds); focused unit runs covered
  map/cork/replay, mines, revive renderer, mortar/gamepad/touch cancel,
  aim-guide budget, and rubber bumper behavior.
- Not run: `npm run verify`, Playwright e2e/release/visual, `test:browsers`,
  and hardware gamepad/device checks.

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins `24.22.2` /
`11.19.1`). `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
See `docs/verification.md` and `AGENTS.md` for the durable procedure and
guardrails.
