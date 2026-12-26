# Level preview bumpers (2026-12)

Frozen history for issue #126, "UI: Bumpers should be displayed on level
previews", merged from branch `feat/126-level-preview-bumpers` (PR #142).

## Changes

- Level-select blueprint previews draw rubber bumper cells (`O`) as a pink ring
  with a yellow center, using the rendered bumper prop colors. This applies to
  campaign rooms and horde arenas.
- The test-bridge `level-select` scenario accepts an optional `room` option, and
  `src/main.ts` passes it to `openLevelSelect`, so catalogue scenes can select a
  bumper map. Catalogue scene `ui-level-select-bumper-preview` shows Bumper
  Pinball.
- Unit tests cover bumper markup counts in the preview and bridge room
  forwarding.

## Verification

Local evidence on 2026-12-26 (working tree on `feat/126-level-preview-bumpers`;
workspace Node `24.11.0` / npm `12.2.0`):

- `npx vitest run tests/unit/level-select.test.ts -t "draws rubber bumpers"` —
  failed before the preview change and passed after it.
- `npm run verify:fast` — exit 0 (format, lint, typecheck, all unit tests).
- Not run: `maps:check` (no map changes), browser e2e, visual capture/compare,
  `test:release`, `test:browsers`, full `verify`.

## Limits

- Browser/visual checks were not run locally; the preview was not inspected in a
  browser. Full `test:e2e`, `verify`, `test:release`, and `test:browsers` were
  not run. CI is authoritative.
- The development catalogue in `docs/visual-catalogue/current/` was not updated.
