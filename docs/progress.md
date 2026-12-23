# Toybox Tanks — current progress

Updated: 2026-12-23

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Branch `feat/121-ux-improvements`: issue #121 UX improvements.

- Fullscreen is now an item in the top-most title and pause menus, with in-place
  `Fullscreen` / `Exit Fullscreen` / disabled `Fullscreen unavailable` labels; the
  Options fullscreen row and separate pause exit button are removed.
- Level select uses a native scrollable room/arena list (wheel, swipe, Up/Down,
  Left/Right page steps); pager buttons and hidden-row windowing are removed.
  UI copy uses Room for campaign maps, Arena for horde maps, and Run for horde
  attempts; preview lines include chassis silhouettes and refresh on loadout
  changes.
- Tanks mid-room restart asks for confirmation before calling `restartRoom()`;
  Cancel returns to Tanks with focus on the restart action, and picking tanks
  never mutates the live world.
- Horde runs record per-kind kills and per-player kills/downs in the simulation
  (including mine and Mortar arc owner attribution), and the defeat screen shows
  a structured summary with enemy SVG icons, player panels, and a session-only
  new-best badge. Wave banners name kinds and use enemy SVG icons; the pre-launch
  co-op touch helper appears on level select and Tanks.
- Mobile fixes: landscape hint dismissal persists in touch settings and the hint
  shows only during play, hold-fire distance keeps slider keys local, P1/P2 colors
  are centralized, sound toggles include a speaker icon, and the modal dialog
  traps Tab focus while Options/level-select triggers restore focus.
- Updated scene fixtures and catalogue definitions for the changed HUD, menus,
  Tanks, and horde summary; `docs/visual-catalogue/current/` was not replaced here.

## Next action

Owner: review branch `feat/121-ux-improvements`, playtest the new fullscreen,
scrolling level select, Tanks confirmation, and horde summary flows, compare the
visual scenes, and apply GitHub updates. After review, extract a fresh screenshot
baseline with `npm run capture:visual:baseline`; `docs/visual-catalogue/current/`
still records earlier development evidence, not aesthetic approval.

## Open items

- Full visual comparison/baseline capture and non-Chromium browser suites
  (`test:browsers`) were not run here; see Verification.
- Physical mobile controls, landscape hint feel, and audible mix still need owner
  hardware checks.

## Verification

Local evidence on 2026-12-23 (working tree on `feat/121-ux-improvements`; Node
`24.11.0` / npm `12.2.0`):

- `npm run verify:fast` — exit 0 (format, lint, typecheck, unit tests).
- `npm run maps:check` — exit 0 (all campaign rooms and horde arenas valid; only
  non-blocking warnings).
- `npm run test:coverage` — exit 0 (simulation coverage thresholds met).
- Chromium e2e (`playwright.sandbox.config.ts --project=chromium --workers=1`,
  with temporary `--no-sandbox --use-gl=swiftshader --enable-unsafe-swiftshader`
  launch flags, config removed after the run) — all tests passed, including menu
  layout for `horde-defeat`, fullscreen flows from title/pause, scrollable level
  select and reachability, Tanks confirmation, mobile hint persistence, and the
  pre-launch touch helper.
- Release suites (`npm run build`, `npm run build:single`, `npm run build:context`
  then Chromium release tests with temporary sandbox launch flags) — all 14
  tests passed, including fullscreen review regressions and the release journey.
- Not run: visual candidate capture/compare, `test:browsers` (Firefox/WebKit),
  and CI.

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins in `package.json`).
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"` with Chromium
revision `1248`/headless shell `156.0.8078.4`. See `docs/verification.md` and
`AGENTS.md` for the durable procedure and guardrails.
