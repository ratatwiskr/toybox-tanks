# Toybox Tanks — current progress

Updated: 2026-12-22

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Branch `feature/100-remove-vehicle-labels` (Refs #100) removes vehicle labels
and makes game text unselectable:

- Alive player and enemy vehicles no longer draw the `P1`/`P2` or enemy-kind
  letter label in the canvas renderer. Disabled-player `P1/P2 OUT` and horde
  `Returns at wave clear` labels remain.
- The page shell and touch control layer (including the landscape rotate hint)
  use `user-select: none` with `-webkit-user-select: none`, so mobile touches
  do not select text instead of controlling a vehicle.

## Next action

Owner: review the removed labels and touch behavior in a real mobile browser.

## Open items

- No browser, e2e, release, or visual capture was run for this change;
  appearance and touch-text selection are not verified in a browser by the
  implementing model.
- `docs/visual-catalogue/current/` was not refreshed; older candidate captures
  may still show the removed labels.

## Verification

Local evidence on 2026-12-22 (working tree on
`feature/100-remove-vehicle-labels`, based on `origin/main` `bed4d7c`; Node
`24.11.0` / npm `12.2.0`):

- Focused renderer and touch-text-selection tests failed before the change
  (labels still drawn, CSS rules missing) and passed after it — exit 0.
- `npx prettier --write tests/unit/touch-text-selection.test.ts` — exit 0.
- `npm run verify:fast` — exit 0 (format, lint, typecheck, 63 files / 665
  tests).
- Not run: `npm run verify`, `test:coverage`, `maps:check`, browser/e2e/release/visual
  suites (including the new computed `user-select` assertion in
  `tests/e2e/mobile.spec.ts`).

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins `24.22.2` /
`11.19.1`). `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
See `docs/verification.md` and `AGENTS.md` for the durable procedure and
guardrails.
