# Toybox Tanks — current progress

Updated: 2026-12-29

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Branch `fix/125-mortar-bounce-preview` (rebased on `main`; PR #143): issue #125
"Bug: Mortar shots don't bounce, don't display reflected preview aim help".

- An idle Mortar aim guide draws only the primary dashed line; it no longer draws
  a reflected segment or reflection marker at permanent walls or rubber bumper
  props. `src/render/renderer.ts` gates the reflected preview, and
  `MORTAR.wallBounces` is 0 in `src/sim/chassis.ts`.
- Mortar charge preview, landing marker, and aim-line budget are unchanged.
  Striker keeps wall and bumper reflection previews; Bulwark keeps the bumper
  preview without wall reflection.
- New visual fixture `mortar-aim-guide` shows idle P1/P2 Mortars aiming at a
  permanent wall and a rubber bumper. Renderer, chassis, and visual-fixture unit
  tests cover the gate.
- `docs/architecture.md` records the reflected-preview contract. Issue #126
  evidence is in `docs/history/level-preview-bumpers-2026-12.md`.

## Next action

Owner: force-push the locally rebased PR #143 branch so CI reruns, then review the
open PR and apply GitHub updates. This is a visual change: compare and review
`mortar-aim-guide`, then extract a fresh screenshot baseline with
`npm run capture:visual:baseline` (the saved checkpoint does not include the new
scene).

## Open items

- The saved development visual baseline was not refreshed because it lacks the
  new scene; comparison exited 1 only for that expected missing-scene path and
  the coverage check.
- Browser e2e, full `verify`, `test:release`, and `test:browsers` were not run.
  CI is authoritative. Owner playtesting should confirm the idle Mortar guide
  reads clearly in live rooms.
- Follow-up issue draft from the #125 decision: clean up unused legacy Mortar
  fields (`shellSpeed`, `firingCooldown`, `magazineSize`, `shellRechargeTime`).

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

## Environment

Sandbox Node and npm differ from the Volta pins in `package.json`. Chromium is
available under `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
See `docs/verification.md` and `AGENTS.md` for the durable procedure and
guardrails.
