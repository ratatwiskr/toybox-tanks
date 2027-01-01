# Toybox Tanks — current progress

Updated: 2027-01-01

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Branch `feat/perf-nav` (from `main`): roadmap task 1, performance for enemy
navigation.

- `src/sim/nav.ts` now uses a tile occupancy grid stored on `World.nav`, updated
  when a shell or blast destroys cork. `passable` reads the grid, `bfs` uses
  numeric cell indices with an `Int32Array` queue and head index, and `pathTo`
  omits the start cell centre so a reused chase path keeps moving forward.
- Roamer and Bruiser reuse chase paths. They replan only when the target
  changes cell, the path is empty or blocked, the tank stops making progress, or
  a deterministic per-index timer expires. Aiming, bank selection, and mine
  escape stay immediate. `EnemyAi` fields are initialized in `createTank`, map
  loads, and horde spawns.
- `scripts/bench-nav.ts` (`npm run bench:nav`) runs a 48x13 test map with 12
  moving roamers. Local before/after on the sandbox Node 24.11 (not a real
  browser or the slowest device):
  - before: 1102.9 ms for 600 ticks (1.838 ms/tick), 0 enemies moved >20 px
    (stalled at tile centres), 68 px total travel;
  - after: 608.0 ms for 600 ticks (1.013 ms/tick), 12 enemies moved >20 px,
    2839.7 px total travel.

## Next action

Owner: profile a browser build on the slowest target device and split simulation
from rendering before deciding whether an offscreen floor/wall cache is needed.
Review the timed replanning behaviour and the faster enemy movement.

## Open items

- Node dependencies (`node_modules`) are not installed in this sandbox, so
  `npm run verify:fast`, coverage, `maps:check`, browser suites, and the tracked
  `npm run bench:nav` (Vite SSR) were not run. The local simulation benchmark
  used a temporary copy of `src/` with explicit `.ts` import extensions and
  Node's built-in type stripping. Focused unit files (`nav`, `enemies`,
  `cork-combat`, `world`, `combat`) were run through a temporary Vitest shim:
  all passed (4, 29, 16, 20, 15 tests).
- No real browser or device profile was done; rendering dominance is unknown.
- `docs/backlog.md` had uncommitted owner edits before this branch and was left
  untouched.

## Verification

- `node .tmp/prep-src.mjs ... && node .tmp/bench.mjs ...` on the 48x13 map:
  before `1102.942 ms` total, after `608.041 ms` total. Numbers are from the
  sandbox Linux container, not the owner's device.
- Focused unit files ran with Node 24.11 via the temporary `.tmp` harness:
  nav 4/4, enemies 29/29, cork-combat 16/16, world 20/20, combat 15/15.
- Not run: `npm run verify:fast` (format, lint, typecheck, all unit tests),
  `npm run maps:check`, `npm run bench:nav`, coverage, e2e, release, visual.

## Environment

Sandbox Node and npm differ from the Volta pins in `package.json`. Chromium is
available under `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
See `docs/verification.md` and `AGENTS.md` for the durable procedure and
guardrails.
