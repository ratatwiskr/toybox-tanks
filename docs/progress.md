# Toybox Tanks — current progress

Updated: 2026-12-13

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub. The snapshot below is
a convenience, not permission to infer merge state.

## Active work

Issue #89 / PR [#90](https://github.com/ratatwiskr/toybox-tanks/pull/90)
(`fix/89-preserve-session`) keeps the paused World and audio session alive while
the room picker or a confirmation dialog is open. The picker is now a view over
the current world; Back, Escape and gamepad B return one layer and restore focus;
only Resume unpauses. Switching/restarting a live room and ending a run ask first,
while defeat Retry stays immediate. Enter/A on a room row only selects it and
moves focus to the explicit launch control.

Local branch was rebased onto `main` `a05379c`; regression commit `d889ada` fails
on the test-only tree immediately after `Choose room`. The production fix and the
updated e2e coverage are in the working tree, not committed or pushed. The remote
PR head is still `310251a`, so GitHub CI does not reflect this work yet.

## Feature summary

All manifest-listed SVG art is merged and checked in: tanks (including the cracked
Bruiser), wall, three cork stages, two shells, two mines plus `tile-mine-armed`,
pom and marker, decals, and seven effects. The renderer draws each through the
manifest with independent procedural fallback. Decals are capped at 48 and reset
with the world. `fx-explosion` remains deliberately unused. `drawPickupGlow()` is
exported and covered, but no world entity consumes it because the game has no
pickup state; its SVG is not visible in normal play.

## Open items

- Commit and push the #89 implementation and test updates to PR #90. GitHub writes
  are unavailable in the sandbox, so CI has not run on this tree.
- Physical device/controller checks remain separate. Touch and gamepad coverage
  here is Chromium CDP touch and a synthetic pad, not hardware verification.
- The new confirmation dialog and the picker's `Back` label are not added to the
  development visual catalogue; the task did not include catalogue refresh work.
  `menu-layout` proves no-scroll fit at 667x375 and 844x390, but appearance was
  not inspected by the implementing model.
- Formal visual regression remains deferred (ADR 0001).

## Verification

On 2026-12-13, working tree on top of `d889ada` (itself rebased onto `main`
`a05379c`), Node `24.22.2`, npm `11.19.1`, with
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`:

- Test-only commit `d889ada`: `npx playwright test tests/e2e/menu-session.spec.ts
--project=chromium` failed as expected after `Choose room` because the paused
  world was replaced (`state` `paused` -> `menu`, `ticks` 2 -> 0, shell list
  emptied, `shots` 1 -> 0).
- `npm run verify:fast`: exit 0; format, lint and typecheck clean, 47 unit files /
  461 tests passed.
- `npm run maps:check`: exit 0; 19 rooms checked, 0 invalid, 44 warnings.
- `npm run test:coverage`: exit 0; 91.71% statements, 84.77% branches, 96.06%
  functions, 92.59% lines.
- `npm run test:e2e -- --workers=1` (CI parity): exit 0; 129 Chromium tests
  passed, including the new session-preservation, confirmation, keyboard/gamepad
  parity, touch no-fire and short-landscape fit checks. Two earlier local runs at
  2 workers each hit one unrelated timing-sensitive test (`background-touch`,
  `hud-layout`); each of those specs passed standalone immediately afterwards.
- `npm run test:visual`: exit 0; unapproved candidate capture completed.
- `npm run test:release`: exit 0; 14 release tests passed (hosted, single-file,
  context and fullscreen review).

## Environment

Node `24.22.2`, npm `11.19.1` (Volta). Raw Playwright commands need
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`; the three visual workflow
commands handle this internally. See `docs/verification.md` and `AGENTS.md` for
the durable procedure and guardrails.
