# Toybox Tanks — current progress

Updated: 2026-12-14

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub. The snapshot below is
a convenience, not permission to infer merge state.

## Active work

Issue #83 / PR [#87](https://github.com/ratatwiskr/toybox-tanks/pull/87)
(`feat/83-pr2-combat-pivot-room`) adds the PR 2 combat-pivot playtest room. The local
working tree on top of remote head `e1c620d` is not committed or pushed, so GitHub CI
does not reflect it yet.

The local branch now wires the playable entry point: `?pivot=1` boots directly into
`Pivot Room: Crossfire` with one-hit players, two-shell recharge, lethal friendly fire,
shared `R` restart, pivot room name/speed in the HUD, one-heart player pills, and
two magazine pips. `?pivot=baseline-speed` keeps the identical room and encounter while
restoring campaign movement and shell speed for the A/B comparison; `&mode=solo` runs
the room solo. Campaign rooms, `MAPS` order, controls, swept collision, fixed step, and
HUD layout are unchanged.

The local `dist-single/index.html` build contains the playtest entry. Open it through
`file://` with `?pivot=1` (or `?pivot=baseline-speed`) for the offline playtest.

## Feature summary

PR #90 (`cd68583`) keeps paused sessions while browsing rooms; PR #80 (`a05379c`) adds
the touch-control layout; PR #86 (`0d0f00c`) adds the PR 1 explosion SVGs. All
manifest-listed SVG art is merged and checked in. The renderer draws each through the
manifest with independent procedural fallback. Decals are capped at 48 and reset with
the world. `fx-explosion` remains deliberately unused. `drawPickupGlow()` is exported
and covered, but no world entity consumes it.

## Open items

- Commit and push the PR #87 local working tree. GitHub writes are unavailable in the
  sandbox, so CI has not run on this tree. The only remote check for `e1c620d` reports
  `verify` failure; job logs require repository admin, so re-run CI after pushing rather
  than treating the remote result as resolved.
- The locally built single-file artifact was smoke-tested mechanically, but the
  implementing model cannot inspect images; the owner still needs the two-player A/B
  playtest and an appearance check.
- The pivot room is registered as catalogue scene `ui-combat-pivot`; the overwriteable
  `docs/visual-catalogue/current/` checkpoint was not refreshed locally, so
  `test:visual:compare` will report the new scene as a coverage change until a deliberate
  capture/refresh.
- Physical device/controller checks remain separate. Automated touch/gamepad coverage
  is not hardware verification.
- Formal visual regression remains deferred (ADR 0001).

## Verification

On 2026-12-14, working tree on top of `e1c620d`, Node `24.22.2`, npm `11.19.1`, with
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`:

- `npx vitest run tests/unit/combat-pivot.test.ts`: exit 0; 12 tests passed after fixing
  the unrun ammo-timing and shell-cancel assertions and isolating the ammo encounter from
  room self-banks.
- `npm run test:unit`: exit 0; 48 files / 478 tests passed.
- `npm run test:coverage`: exit 0; 92.03% statements, 84.92% branches, 96.24%
  functions, 92.88% lines, above the configured thresholds.
- `npm run verify:fast`: exit 0; format, lint, typecheck and unit tests passed.
- `npm run test:e2e:smoke` (`--grep @smoke`, Chromium): exit 0; 6 tests passed, including
  the `?pivot=1` load, magazine HUD, R restart, campaign HUD restoration, solo pivot mode,
  and `?pivot=baseline-speed` preset label.
- `npm run maps:check`: exit 0; 19 campaign rooms checked, 0 invalid, 44 warnings. The
  pivot room is validated separately by its unit test (0 errors, 0 warnings).
- `npm run build:single`: exit 0; standalone `dist-single/index.html` built.
- `npx playwright test --config playwright.release.config.ts tests/release/single.spec.ts
--project=chromium`: exit 0; 3 tests passed, including the new offline
  `file://.../index.html?pivot=1` room smoke.
- `npm run test:e2e` (full Chromium suite), `npm run verify`, and
  `npm run test:browsers` were not run locally for this tree, per the focused-iteration
  request.

## Environment

Node `24.22.2`, npm `11.19.1` (Volta). Raw Playwright commands need
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`; the three visual workflow
commands handle this internally. See `docs/verification.md` and `AGENTS.md` for the
durable procedure and guardrails.
