# Toybox Tanks — current progress

Updated: 2026-12-26

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Branch `fix/133-replace-mortar-svg` (based on `main`): issue #133 "Replace mortar
svg".

- `src/assets/svg/shell-mortar.svg` (P1), `src/assets/svg/shell-mortar-p2.svg`
  (P2), and `src/assets/svg/pom.svg` (Lobber) use the supplied rocket mortar-shell
  art. The geometry is centered in the existing square 64×64 viewBox with a
  `translate(0 16)` wrapper.
- The owner and enemy palettes map onto the supplied gradients and outlines, so
  P1 keeps blue, P2 keeps amber, and Lobber poms keep rose while sharing one
  silhouette.
- Unit tests pin the rocket shell silhouette alongside the existing palette,
  viewBox, and shared-silhouette contracts. Issue #126 evidence moved to
  `docs/history/level-preview-bumpers-2026-12.md`.

## Next action

Owner: review branch `fix/133-replace-mortar-svg`, create the PR from
`.tmp/github/issue-133.md`, and apply GitHub/PR updates. This is a visual change:
compare and review the mortar round scenes (`svg-atlas`, `lobber-pom`,
`mortar-arc-in-flight`), then extract a fresh screenshot baseline with
`npm run capture:visual:baseline`.

## Open items

- Development visual comparison could not complete: the saved baseline is stale
  (it lacks the #126 bumper-preview scene) and its Node environment metadata
  differs from this workspace. Actual captures show the new shells, but the
  catalogue in `docs/visual-catalogue/current/` was not updated.
- Full `test:e2e`, `verify`, `test:release`, and `test:browsers` were not run.
  CI is authoritative. Owner playtesting should confirm the rocket mortar rounds
  read clearly in live rooms.

## Verification

Local evidence on 2026-12-26 (working tree on `fix/133-replace-mortar-svg`;
workspace Node `24.11.0` / npm `12.2.0`):

- `npx vitest run tests/unit/svg-loader.test.ts -t "rocket mortar-shell silhouette"`
  — failed before the art change on the new silhouette assertions, passed after
  it.
- `npx vitest run tests/unit/svg-loader.test.ts` — exit 0.
- `npm run verify:fast` — exit 0 (format, lint, typecheck, all unit tests).
- `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright" TOYBOX_REVIEW_SCENES=svg-atlas,lobber-pom,mortar-arc-in-flight npm run test:visual:compare`
  — Chromium GPU process crashed before launch (environment blocker). Retried
  with a temporary config that added `--no-sandbox --use-gl=swiftshader
--enable-unsafe-swiftshader` (removed after the run): captures succeeded, but
  comparison exited 1 on the stale baseline and `Capture environment differs:
node`; the baseline stayed unchanged. Actual images under
  `test-results/visual-review/` show the blue, amber, and rose rocket shells in
  those scenes.
- Not run: `maps:check` (no map changes), browser e2e, `test:coverage`,
  `test:release`, `test:browsers`, full `verify`.

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins in `package.json`).
Chromium is available under `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
See `docs/verification.md` and `AGENTS.md` for the durable procedure and
guardrails.
