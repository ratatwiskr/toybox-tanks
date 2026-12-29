# Issue #125: Mortar bounce preview removal

Frozen evidence for issue #125 "Bug: Mortar shots don't bounce, don't display
reflected preview aim help" and PR #143 on branch
`fix/125-mortar-bounce-preview`.

## Changes

- An idle Mortar aim guide draws only the primary dashed line; it no longer
  draws a reflected segment or reflection marker at permanent walls or rubber
  bumper props. `src/render/renderer.ts` gates the reflected preview, and
  `MORTAR.wallBounces` is 0 in `src/sim/chassis.ts`.
- Mortar charge preview, landing marker, and aim-line budget are unchanged.
  Striker keeps wall and bumper reflection previews; Bulwark keeps the bumper
  preview without wall reflection.
- Visual fixture `mortar-aim-guide` shows idle P1/P2 Mortars aiming at a
  permanent wall and a rubber bumper. Renderer, chassis, and visual-fixture unit
  tests cover the gate.
- `docs/architecture.md` records the reflected-preview contract. Issue #126
  evidence is in `docs/history/level-preview-bumpers-2026-12.md`.

## Verification

Local evidence on 2026-12-26 (working tree on
`fix/125-mortar-bounce-preview`; workspace Node `24.11.0` / npm `12.2.0`):

- `npx vitest run tests/unit/renderer.test.ts tests/unit/chassis.test.ts tests/unit/visual-scenes.test.ts`
  — failed before the fix on the new Mortar wall/bumper preview assertions;
  passed after the fix (90 tests).
- `npm run verify:fast` — exit 0 (format, lint, typecheck, all unit tests).
- `npm run test:coverage` — exit 0; thresholds met.
- `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright" TOYBOX_REVIEW_SCENES=mortar-aim-guide npm run test:visual:compare`
  — Chromium GPU process crashed before launch (environment blocker). Retried
  with a temporary config that added `--no-sandbox --use-gl=swiftshader
--enable-unsafe-swiftshader` (removed after the run): capture succeeded,
  comparison exited 1 because `mortar-aim-guide` is absent from the saved
  baseline (expected until baseline refresh). Actual captures are under
  `test-results/visual-review/`; they show no reflected bounce segment or marker.
- Not run: `maps:check` (no map changes), `test:e2e`, `test:release`,
  `test:browsers`, full `verify`.
- Local rebase onto `main` on 2026-12-29 resolved `docs/progress.md` and
  `docs/history/README.md` and updated the new renderer tests to match the halo
  aim-guide style as well as the legacy plain style. `npm run verify:fast` after
  the rebase — exit 0 (format, lint, typecheck, unit tests).
