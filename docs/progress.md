# Toybox Tanks — current progress

Updated: 2026-12-21

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Branch `feature/add-horde-mode` (Refs #107) adds horde mode:

- `src/sim/horde.ts`, horde arenas and gate validation in `src/sim/maps.ts`,
  `World.runKind`/`World.horde`/`World.gates`, wave-end co-op revive, horde
  menu/level-select/HUD/banner, audio cues, gate rendering, test-bridge horde
  scenarios, visual scene `horde-gates`, and unit coverage (commits `dcda6db`,
  `4492f9e`).
- Committed `3a4c171`: horde vehicles are solid and push each other apart with
  no collision damage; spawn plans round-robin across at least two active gates
  in short bursts; horde sentries step clear of gate entries; moving enemies
  steer around allies; direct enemy fire holds while an ally blocks the shot
  line. Horde map validation's unreachable-spawn check is simplified, and
  `gateCountForMap` replaces duplicate gate-count helpers in `main.ts` and
  `level-select.ts`.
- Current working-tree slice: the same solid vehicle collision, ally steering,
  and ally-blocked fire hold now apply in campaign too (no collision damage);
  horde arena 4 `Bumper Yard` adds a rubber-bumper-heavy layout. Durable rules
  updated in `AGENTS.md` and `docs/architecture.md`.

## Next action

Owner: playtest vehicle blocking in campaign and horde, spawn spread, gate
clearing, ally-blocked fire, and Bumper Yard in a browser, then update the horde
PR description/checks on GitHub.

## Open items

- Browser suites (`test:e2e`, `test:visual`, `test:release`, `test:browsers`) and
  full `npm run verify` were not run in this environment.
- The visual catalogue (`docs/visual-catalogue/current/`) was not refreshed; the
  horde gate, banner, and new Bumper Yard appearance still need browser review.
- Visual/mechanic judgement of collision push feel and how quickly sentries
  clear gates needs playtesting; automated tests prove non-overlap and damage
  invariants only.

## Verification

Local evidence on 2026-12-21 (working tree on `feature/add-horde-mode`, parent
`3a4c171`; Node `24.11.0` / npm `12.2.0`):

- `npm run verify:fast` — exit 0 (format, lint, typecheck, 62 files / 651 tests,
  including the unchanged `pr4-striker-replay.test.ts` golden fixture).
- `npm run test:coverage` — exit 0 (62 files / 651 tests; sim thresholds pass:
  93.3% statements, 85.79% branches, 97.3% functions, 94.45% lines).
- `npm run maps:check` — exit 0 (`20 rooms checked: 0 invalid, 40 warnings.`;
  `4 horde arenas checked: 0 invalid, 0 warnings.`).
- Focused runs during implementation covered `tests/unit/collision.test.ts`,
  `horde.test.ts`, `horde-maps.test.ts`, `cork-combat.test.ts`, `revive.test.ts`,
  `test-bridge.test.ts`, `maps.test.ts`, `level-select.test.ts`, and
  `pr4-striker-replay.test.ts`.
- Not run: full `npm run verify`, Playwright e2e/release/visual, `test:browsers`,
  and hardware gamepad/device checks.
- Previous slice evidence (commit `3a4c171`): `verify:fast` exit 0 (62 files /
  648 tests), `test:coverage` exit 0, `maps:check` exit 0, `format:check` exit 0.

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins `24.22.2` /
`11.19.1`). `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
See `docs/verification.md` and `AGENTS.md` for the durable procedure and
guardrails.
