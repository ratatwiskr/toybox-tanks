# Toybox Tanks — current progress

Updated: 2026-11-30

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub. The snapshot below is
a convenience, not permission to infer merge state.

## Active work

Issue #58 A3 (tank SVG art) is implemented and locally committed on branch
`feature/58-a3-svg-tanks`, based on `main` at
`cdbc984406d084c3346b97e3031be5f8b16488e2`. A2 was merged to `main` as PR
[#64](https://github.com/ratatwiskr/toybox-tanks/pull/64) at the same commit.
The branch has not been pushed and has no A3 PR, check runs, comments, labels,
merge, or other GitHub write. The owner reported playtesting successful on
2026-11-30; formal visual regression and CI on the pushed head remain open.
PR [#63](https://github.com/ratatwiskr/toybox-tanks/pull/63) remains open; the
owner should close it without merging.

The A2 and earlier merged-work evidence lives on GitHub and in
`docs/history/`. The former PR #47 progress snapshot is archived in
`docs/history/enemy-variety-2026-11.md`.

## Feature summary

Seven checked-in SVGs supply tank art: `tank-p1`, `tank-p2`, `tank-sentry`,
`tank-roamer`, `tank-bruiser`, `tank-lobber`, and `tank-prankster`. The renderer
receives decoded `hull`, `turret`, and optional `windup-key` layers through
`setTankImages`. Hull is drawn at `bodyHeading(tank) + PI/2`, turret at
`tank.angle + PI/2`, and the key uses `scaleX(cos(time * 22))` while winding
(player cooldown or enemy charge). HP pips, charge ring, invulnerability flicker,
OUT marker, and P1/P2 labels remain code-drawn overlays. Each tank falls back
independently to the procedural drawing when its asset is missing or invalid,
using the existing single asset warning. Simulation, collision radii, muzzle
geometry, timing, gameplay, overlays, and release behavior are unchanged; there
is no runtime fetch, external resource, user-input SVG loading, or new dependency.

## Verification

Recorded on the A3 working tree based on `cdbc984` before the local commit; no
source changed afterward. The source diff contains `src/main.ts`, `src/render/renderer.ts`,
`tests/unit/renderer.test.ts`, `tests/unit/svg-loader.test.ts`,
`tests/e2e/svg-loader.spec.ts`, the seven new tank SVGs, and the refreshed
development catalogue. Pre-existing untracked `reference/26-11-*` directories
were left untouched. Node `24.22.2` and npm `11.19.1` came from the pinned
toolchain; raw browser commands used `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`.

| Command                                                                                             | Result                                                                                                       |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm run test:unit -- tests/unit/renderer.test.ts tests/unit/svg-loader.test.ts`                    | passed: 45 tests                                                                                             |
| Python `xml.etree.ElementTree` parse of the seven SVGs                                              | passed: all seven parsed                                                                                     |
| `npm run test:visual:compare` before refresh                                                        | exit 1: 48 failed / 3 passed; all failures were expected image differences; checkpoint was not overwritten   |
| `npm run test:visual:report`                                                                        | served the candidate report on loopback port 9323; later stopped (exit 143/SIGTERM)                          |
| `npm run capture:visual:baseline`                                                                   | exit 0; development catalogue refreshed; generated `index.html` and `manifest.json` normalized with Prettier |
| `npm run test:visual:compare` after refresh                                                         | exit 0: 51 passed                                                                                            |
| `npm run verify:fast`                                                                               | exit 0: format, lint, typecheck, 43 files / 386 unit tests                                                   |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run verify`                              | exit 0: coverage, 33 Chromium E2E, 1 visual candidate, 7 release tests                                       |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:browsers -- --project=chromium` | exit 0: 3 hosted release smoke tests                                                                         |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:browsers -- --project=webkit`   | exit 0: 3 hosted release smoke tests                                                                         |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:browsers -- --project=firefox`  | exit 0: 3 hosted release smoke tests                                                                         |

The full `verify` and browser suites ran before the final documentation-only
edits. After those edits, `npm run format:check` and `npm run verify:fast` were
rerun on the exact final working tree and passed.

Coverage from the full gate: 89.81% statements, 82.79% branches, 95.37% functions,
90.71% lines. The first `verify` attempt failed because a stale non-test Vite
server on port 5173 was reused, so `__TEST_BUILD__` was false and 20 E2E tests
could not find the test bridge. After stopping that server and the old visual
report server, a clean rerun passed; no test or guardrail was weakened. No CI
run has occurred for the uncommitted A3 work.

## Visual evidence and limitations

The development gallery is `docs/visual-catalogue/current/index.html`. No scene
ID was added. The pre-refresh comparison showed image changes in 48 of the 50
scene captures; `ui-level-select` and `touch-portrait-paused` were unchanged.
The implementation model cannot inspect images, so the refreshed catalogue is
candidate evidence only. The owner reported playtesting successful on
2026-11-30; automated captures alone do not prove aesthetics, control feel, or
cooperation and are not a formal visual regression approval.

Automated WebKit is not physical Safari/iOS verification, and synthetic
gamepads are not hardware verification. Firefox passed in this session; if a
sandbox launch denial recurs, report it as a blocker rather than weakening the
sandbox.

## Open items

- Owner: push `feature/58-a3-svg-tanks` and open one PR into `main`; CI must run
  on the exact pushed head SHA.
- Owner: close PR #63 without merging.
- Formal visual regression remains deferred (ADR 0001); local playtesting passed.

## Environment

Node `24.22.2`, npm `11.19.1` (Volta). Raw Playwright commands need
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`; the three visual workflow
commands handle this internally. See `docs/verification.md` and `AGENTS.md` for
the durable procedure and guardrails.
