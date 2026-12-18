# Toybox Tanks — current progress

Updated: 2026-12-18

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Issue #83 PR 4 (Striker & Mortar) slices 01–05 are implemented locally on
`feature/83-pr4-add-striker-and-mortar-player-vehicles` at `e9e3a30`
(all commits `Refs #83` except the earlier `2a89e37` UI checkpoint). PR #92 is open
against `main` (`b8c34ea`) with remote head `9590e33`; local commits after that are
unpushed. CI is authoritative on the pushed SHA only. No merge or GitHub write was made.
The full plan is in `docs/plans/pr4-striker-mortar/`.

## Feature summary

PR 4 adds a Striker/Mortar loadout (default Striker/Striker), shootable armed mines
with restored remote detonation and one-active-mine/unlimited-uses rules, and a
tap/hold Mortar lob with shared landing math, stand-still firing, a 1.25 s
post-launch ground lock for players and Lobbers, and mine-level player-arc blast.
Renderer, UI, SVG art and a development visual catalogue cover the new states.
Room geometry and order are unchanged; the golden replay was re-baselined only for
room 9's Lobber. ADR 0007 records the durable rules; ADR 0006 remains the default
combat ruleset.

Follow-up fix commits on top of the original PR4 slice work: `655a385` and `e9e3a30`
restore direct Striker shells to the bullet silhouette (mortar rounds remain the
lobbed arc/pom silhouette with owner/enemy accent colors) and make Mortar/Lobber
stabilizer claws a separate SVG layer shown only while actually locked/charging.

## Open items

- Owner playtest and GitHub update/push/merge for PR #92; CI is authoritative once
  the local head is pushed.
- The development visual catalogue at `docs/visual-catalogue/current/` is being
  refreshed as development evidence (not an approved baseline); compare before
  treating it as reviewed. Formal visual regression remains deferred (ADR 0001).
- Physical device/controller, shared-keyboard, real Safari/iOS and touch-feel checks
  are separate (see `docs/verification.md`).

## Verification

Latest local evidence (Node `24.22.2` / npm `11.19.1`, Volta):

- `e9e3a30` (clean at time of check): `npm run verify:fast` — exit 0 (56 files /
  511 tests, log `.tmp/verify-fast-shell-clamps2.log`). Focused
  `npx vitest run tests/unit/svg-loader.test.ts tests/unit/renderer.test.ts` — exit 0
  (67 passed) after the shell/clamp fix.
- `378057d`: `CI=1 PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run verify`
  — exit 0 (format/lint/typecheck clean; `maps:check` 19 rooms / 0 invalid / 44 warnings;
  coverage 511 tests, 94.78% statements / 88.99% branches / 98.01% functions /
  95.52% lines; `test:e2e` 147 passed; candidate capture 1 passed; `test:release` 14 passed).
- `378057d`: `CI=1 PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:browsers`
  — exit 0 (9 passed across Chromium, Firefox and WebKit).
- `378057d`: `npm run capture:visual:baseline` exit 0 and `npm run test:visual:compare`
  exit 0 (75 scenes). Catalogue refresh is in progress for the post-`e9e3a30` shell/clamp
  art change; compare/commit evidence must be recorded when that refresh lands.
- Non-CI standalone caveats at `378057d`: `npm run test:coverage` hit the 30 s global
  timeout on the golden replay; `npx vitest run --coverage --testTimeout=120000` and the
  CI=1 `verify` coverage run passed. Non-CI `npm run test:release` failed once on
  `fullscreen-review-clip.spec.ts` (13 passed / 1 failed); the isolated spec passed 6/6
  and the CI=1 full release run passed 14/14. No config or test was weakened.
- Offline single-HTML `file://` smoke passed inside `test:release`
  (`tests/release/single.spec.ts`); manual interactive offline playtest remains NOT RUN.

## Environment

Node `24.22.2`, npm `11.19.1` (Volta). Raw Playwright commands need
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`; the three visual workflow
commands handle this internally. See `docs/verification.md` and `AGENTS.md` for the
durable procedure and guardrails.
