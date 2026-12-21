# Issue #103 — Fixes and improvements (merged)

This is frozen evidence for completed PR
[#106](https://github.com/ratatwiskr/toybox-tanks/pull/106), merged to `main`
as `c65040d`. It is not active work or an assignment.

## Outcome

All #103 slices were implemented on `feature/103-polish-consistency`:

- §2B: Room 17 (Corner Shark) hint matches the one-hit rules.
- §2C: Striker uses `mineStock: 1`; laying a mine sets `player.mines` to 0 and
  the mine slot recharges after the active mine is gone. HUD pips and the tank
  card match actual availability.
- §2D: Downed co-op players show a dashed 36 px revive pickup range ring.
- §2E: Gamepad B and LT cancel a charged Mortar lob through optional
  `Command.cancel`; `syncHoldFireMode()` is unchanged.
- §3.2: Each player gets `AIM_LINE_SHOTS = 3` dashed aim-guide shots per room;
  the counter resets on new world/restart, and `wallBounces === 0` still hides
  wall-bounce previews.
- §4: Map validation errors when an enemy is unreachable with intact cork
  treated as solid. Non-cork doorways were opened in Cork Keep, The Fortress,
  Spiral, Double Bunker, and The Gauntlet. All 20 rooms are valid.
- §5: Rubber bumper prop (`O`, SVG `prop-bumper`) reflects shells at 100%
  without spending wall bounces, caps consecutive bumper hits, resets the
  consecutive count on a wall bounce, blocks movement/sight, renders a brief
  squash/flash, and is placed as a placeholder in Block Party and Crossfire
  Alley.

## Verification evidence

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

A deliberate fixture change re-baselined the Cork Keep (room 4) golden replay
trace in `tests/fixtures/pr4-striker-replay.json` after opening the non-cork
doorway; rooms 0, 8, and 18 were unchanged.

Git retains the full commit history and earlier `docs/progress.md` revisions.
