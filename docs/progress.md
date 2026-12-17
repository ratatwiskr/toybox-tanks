# Toybox Tanks — current progress

Updated: 2026-12-17

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Issue #83 PR 4 (Striker & Mortar) slices 01–05 are implemented locally on
`feature/83-pr4-add-striker-and-mortar-player-vehicles` at `378057d`
(all commits `Refs #83` except the earlier `2a89e37` UI checkpoint). PR #92 is open
against `main` (`b8c34ea`) with remote head `9590e33`; the local branch is ahead and
unpushed, so CI has not run on `378057d`. No push, merge, or GitHub write was made.
The full plan, per-slice evidence and proposed PR text are in
`docs/plans/pr4-striker-mortar/` and `.tmp/github/pr-92.md`.

## Feature summary

PR 4 adds a Striker/Mortar loadout (default Striker/Striker), shootable armed mines
with restored remote detonation and one-active-mine/unlimited-uses rules, and a
tap/hold Mortar lob with shared landing math, stand-still firing, a 1.25 s
post-launch ground lock for players and Lobbers, and mine-level player-arc blast.
Renderer, UI, SVG art and a development visual catalogue cover the new states.
Room geometry and order are unchanged; the golden replay was re-baselined only for
room 9's Lobber. ADR 0007 records the durable rules; ADR 0006 remains the default
combat ruleset.

## Open items

- Owner playtest and GitHub update/push/merge for PR #92; CI is authoritative once
  the local head is pushed.
- The development visual catalogue at `docs/visual-catalogue/current/` is refreshed
  evidence, not an approved baseline; formal visual regression remains deferred
  (ADR 0001).
- Physical device/controller, shared-keyboard, real Safari/iOS and touch-feel checks
  are separate (see `docs/verification.md`).

## Verification

At `378057d`, clean tree, Node `24.22.2` / npm `11.19.1` (Volta):

- `npm run verify:fast` — exit 0 (56 files / 511 tests).
- `CI=1 PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run verify` —
  exit 0: format/lint/typecheck clean; `maps:check` 19 rooms, 0 invalid, 44 warnings;
  coverage 511 tests, 94.78% statements / 88.99% branches / 98.01% functions /
  95.52% lines; `test:e2e` 147 passed; candidate capture 1 passed; `test:release`
  14 passed.
- `CI=1 PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:browsers`
  — exit 0 (9 passed across Chromium, Firefox and WebKit).
- `npm run capture:visual:baseline` — exit 0 (development checkpoint replaced);
  `npm run test:visual:compare` — exit 0 (75 scenes passed). Gallery:
  `docs/visual-catalogue/current/index.html`.
- `npm run maps:check`, `npm run build:single`, `npm run build:context` — each exit 0.
- Non-CI standalone caveats: `npm run test:coverage` hit the 30 s global timeout on
  the golden replay; `npx vitest run --coverage --testTimeout=120000` and the CI=1
  `verify` coverage run passed. Non-CI `npm run test:release` failed once on
  `fullscreen-review-clip.spec.ts` (13 passed / 1 failed); the isolated spec passed
  6/6 and the CI=1 full release run passed 14/14. No config or test was weakened.
  Logs: `.tmp/verify-pr4-final.log`, `.tmp/verify-fast-pr4-final.log`,
  `.tmp/test-browsers-pr4.log`, `.tmp/coverage-pr4-extended.log`,
  `.tmp/test-release-pr4.log`.
- Offline single-HTML `file://` smoke passed inside `test:release`
  (`tests/release/single.spec.ts`); a manual interactive playtest of the new controls
  on that build remains NOT RUN.

## Environment

Node `24.22.2`, npm `11.19.1` (Volta). Raw Playwright commands need
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`; the three visual workflow
commands handle this internally. See `docs/verification.md` and `AGENTS.md` for the
durable procedure and guardrails.
