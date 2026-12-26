# Toybox Tanks — current progress

Updated: 2026-12-26

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Branch `feat/126-level-preview-bumpers` (based on `main`): issue #126 "UI:
Bumpers should be displayed on level previews".

- Level-select blueprint previews now draw rubber bumper cells (`O`) as a pink
  ring with a yellow center, using the rendered bumper prop colors. This applies
  to campaign rooms and horde arenas.
- The test-bridge `level-select` scenario accepts an optional `room` option, and
  `src/main.ts` passes it to `openLevelSelect`, so catalogue scenes can select a
  bumper map. New catalogue scene `ui-level-select-bumper-preview` shows Bumper
  Pinball.
- Unit tests cover bumper markup counts in the preview and bridge room
  forwarding.

## Next action

Owner: review branch `feat/126-level-preview-bumpers`, create the PR from
`.tmp/github/issue-126.md`, and apply GitHub/PR updates. This is a visual change:
compare and review `ui-level-select-bumper-preview`, then extract a fresh
screenshot baseline with `npm run capture:visual:baseline`.

## Open items

- Browser/visual checks were not run locally; the preview was not inspected in a
  browser. Full `test:e2e`, `verify`, `test:release`, and `test:browsers` were
  not run. CI is authoritative.
- The development catalogue in `docs/visual-catalogue/current/` was not updated.

## Verification

Local evidence on 2026-12-26 (working tree on
`feat/126-level-preview-bumpers`; workspace Node `24.11.0` / npm `12.2.0`):

- `npx vitest run tests/unit/level-select.test.ts -t "draws rubber bumpers"` —
  failed before the preview change and passed after it.
- `npm run verify:fast` — exit 0 (format, lint, typecheck, all unit tests).
- Not run: `maps:check` (no map changes), browser e2e, visual capture/compare,
  `test:release`, `test:browsers`, full `verify`.

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins in `package.json`).
Chromium is available under `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
See `docs/verification.md` and `AGENTS.md` for the durable procedure and
guardrails.
