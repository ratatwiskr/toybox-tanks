# Toybox Tanks — current progress

Updated: 2026-12-21

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Issue #103 (Fixes and improvements) is implemented locally on branch
`feature/103-polish-consistency` (code head `5c4b467`, based on `main` at
`88b564e`). The remaining #103 slices are complete; PR creation/push and GitHub
updates are pending because the sandbox has no GitHub write credentials.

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

Owner: push `feature/103-polish-consistency`, open the PR using
`.tmp/github/pr-103.md`, and verify CI. Do not merge until the browser/visual
checks and appearance review below are scheduled or waived.

## Open items

- Full `npm run verify` (coverage, e2e, visual, release), `test:browsers`,
  full Chromium e2e, and `test:release` were not run for this branch.
- The visual catalogue (`docs/visual-catalogue/current/`) was not refreshed and
  visible changes (revive ring, aim-guide hide after three shots, bumper
  squash/flash, gamepad cancel feel) were not reviewed in a browser.
- Deliberate fixture change: the Cork Keep (room 4) golden replay trace in
  `tests/fixtures/pr4-striker-replay.json` was re-baselined after opening the
  non-cork doorway; rooms 0, 8, and 18 are unchanged.
- Existing map warnings remain 40 (spawn line-of-sight and cork-only warnings);
  there are no validation errors.

## Verification

Local evidence on 2026-12-21 (working tree matching code head `5c4b467`; docs
commit follows):

- `npm run verify:fast` — exit 0 (format, lint, typecheck, unit: 60 files / 609
  tests).
- `npm run maps:check` — exit 0 (`20 rooms checked: 0 invalid, 40 warnings.`).
- `npm run build` — exit 0 (hosted, single-file, test, and context builds).
- Focused unit runs during implementation covered map/cork/replay, mines,
  revive renderer, mortar/gamepad/touch cancel, aim-guide budget, and rubber
  bumper behavior.
- Not run: `npm run verify`, coverage thresholds, Playwright e2e/release,
  browser visual capture/compare, and hardware gamepad/device checks.

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins `24.22.2` /
`11.19.1`). `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
See `docs/verification.md` and `AGENTS.md` for the durable procedure and
guardrails.
