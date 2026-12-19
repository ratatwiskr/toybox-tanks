# Toybox Tanks — current progress

Updated: 2026-12-19

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Issue #94 (instant turret aiming) is implemented on local branch
`feature/94-instant-turret-aiming` (from `main`, includes merged PR 5 / #93).

- `src/sim/world.ts`: when a command provides absolute `aim` (touch/gamepad), player
  turret snaps to that angle in one fixed step; keyboard `turn` remains rate-limited by
  `CONFIG.turretRotationSpeed`.
- `src/sim/enemies.ts`: sentry/roamer/bruiser/lobber snap turret `angle` instantly to
  their active aim/bank angle (roamer/bruiser aim is applied after `followPath` so path
  movement does not overwrite it). Telegraph/cooldown/LOS/range gates remain unchanged.
  Lobber keeps smooth idle patrol sway when no target is active; prankster unchanged.
- Tests updated/added: player absolute-aim snap + keyboard-rate case (`tests/unit/world.test.ts`,
  `tests/unit/touch.test.ts`), enemy snap + preserved telegraph cases (`tests/unit/enemies.test.ts`),
  mortar test made passive-enemy-safe after instant aim (`tests/unit/mortar.test.ts`), and
  PR4 Striker replay fixture refreshed for the intentional aim-timing change
  (`tests/fixtures/pr4-striker-replay.json`).

## Next action

Commit the #94 slice on `feature/94-instant-turret-aiming` (or hand off) and run full
`npm run verify` / browser checks as needed for PR evidence. Ask owner to apply any
GitHub PR text from a git-ignored draft.

## Open items

- No PR opened/updated by agent (no GitHub write credentials).
- Manual playtest (touch right-stick feel, gamepad right-stick snap, keyboard turn still
  smooth, enemy telegraph readability) not run.
- Physical device/controller and real Safari/iOS checks not run.

## Verification

Local evidence (Node `24.22.2` / npm `11.19.1`, Volta, 2026-12-19):

- `npm run verify:fast` — exit 0 (format/lint/typecheck/unit). Unit: 57 files / 530 tests passed.
- Targeted during iteration: `npx vitest run tests/unit/world.test.ts tests/unit/touch.test.ts tests/unit/enemies.test.ts` — exit 0 (62 tests), then 65 after added enemy cases; `tests/unit/mortar.test.ts` and `tests/unit/pr4-striker-replay.test.ts` rerun after fixture/test adjustment — exit 0.

## Environment

Node `24.22.2`, npm `11.19.1` (Volta). Raw Playwright commands need
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`; the three visual workflow
commands handle this internally. See `docs/verification.md` and `AGENTS.md` for the
durable procedure and guardrails.
