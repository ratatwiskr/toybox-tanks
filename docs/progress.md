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
  Tanks, and horde summary, including the Tanks restart confirmation; a selected
  visual comparison was inspected without replacing
  `docs/visual-catalogue/current/`.
- E2E coverage is trimmed to focused product flows: helper-only mobile/fullscreen
  catalogue capture tests are removed, campaign reachability checks one scrolled
  room per input type, and the smoke subset covers horde launch, native touch,
  synthetic gamepad navigation, and fullscreen fallback in addition to the core
  menu/co-op flows.
- Playtest follow-up: Tanks stats mention mines only on Striker; UI copy uses
  normal case instead of forced uppercase; menu dialogs stack vertically with a
  fixed heading, scrollable content, and bottom actions; Options rows stack one
  per line without horizontal overflow; the horde summary keeps stats scrollable
  between the title and fixed bottom buttons; level select, Tanks, and Options
  keep Back at the bottom; compact buttons use one column.

## Next action

Owner: review branch `feat/121-ux-improvements`, playtest the new fullscreen,
scrolling level select, Tanks confirmation, vertical menus, and horde summary
flows, compare the visual scenes, and apply GitHub updates. After review, extract
a fresh screenshot baseline with `npm run capture:visual:baseline`;
`docs/visual-catalogue/current/` still records earlier development evidence, not
aesthetic approval.

## Open items

- Full visual comparison/baseline capture and non-Chromium browser suites
  (`test:browsers`) were not run here; see Verification.
- Release fullscreen review hit-test flake after `context.spec.ts` under sandbox
  Chromium remains unresolved; see Verification.
- Physical mobile controls, landscape hint feel, and audible mix still need owner
  hardware checks.

## Verification

Local evidence on 2026-12-23 (working tree on `feat/121-ux-improvements`; Node
`24.11.0` / npm `12.2.0`):

- `npm run verify:fast` — exit 0 (format, lint, typecheck, unit tests).
- `npm run maps:check` — exit 0 (all campaign rooms and horde arenas valid; only
  non-blocking warnings).
- `npm run test:coverage` — exit 0 (simulation coverage thresholds met).
- `npm run build`, `npm run build:single`, `npm run build:context` — exit 0.
- Chromium e2e with temporary `--no-sandbox --use-gl=swiftshader
--enable-unsafe-swiftshader` launch flags (config removed after the run) — all
  tests passed, including menu layout for `horde-levels`,
  `tanks-restart-confirm`, and `horde-defeat`, fullscreen flows from title/pause,
  scrollable level select and reachability, Tanks confirmation, mobile hint
  persistence, and the pre-launch touch helper.
- Focused Chromium e2e for the trimmed smoke, mobile/fullscreen catalogue product
  flows, level reachability, mobile, synthetic gamepad, and fullscreen fallback
  specs with the temporary sandbox config — exit 0.
- Visual comparison of selected changed scenes (`ui-horde-level-select`,
  `ui-horde-defeat`, `ui-tanks`, `ui-tanks-restart-confirm`,
  `ui-level-select-tanks-chip`, `ui-level-select`) with a temporary sandbox copy
  of the read-only review config — exit non-zero as expected because the saved
  development checkpoint predates the branch and lacks the new scene; actuals
  and diffs are under `test-results/visual-review/` and the report is under
  `playwright-report/visual-review/`. Inspected the horde legend, defeat accents,
  and Tanks confirmation actuals; baseline files were not changed.
- Chromium release suites with the temporary sandbox config — all passed except
  `fullscreen-review-clip.spec.ts` review-toggle reachability after
  `context.spec.ts` in one worker (`hit #overlay`); the same test passes in
  isolation and after other release specs, and the failure reproduces by running
  `context.spec.ts` before `fullscreen-review-clip.spec.ts` under the sandbox
  launch flags. Not yet diagnosed as environment-specific or product code.
- Playtest-fix follow-up on 2026-12-23: `npm run verify:fast` — exit 0; Chromium
  e2e with the temporary sandbox config — `menu-layout.spec.ts` all passed
  (including normal-case copy, vertical Options scrolling with no horizontal
  overflow, bottom Back placement, and vertical scrollable horde summary),
  `menu-session.spec.ts`, `mobile-layout.spec.ts`, and `gamepad.spec.ts` all
  passed; `smoke.spec.ts`, `input-ownership.spec.ts`, and
  `level-reachability.spec.ts` passed; `mobile.spec.ts` passed except
  `aiming below hold-fire threshold does not fire, and Hold to fire can be
disabled`, which failed once with a timing-sensitive shot count and passed
  when rerun alone. Temporary screenshots at 1280x720 and compact 844x390 for
  the title, Options, Tanks, horde summary, and horde level select were viewed
  and removed; baseline files were not changed.
- Not run: full visual catalogue comparison via `npm run test:visual:compare`,
  `test:browsers` (Firefox/WebKit), and CI.

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins in `package.json`).
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"` with Chromium
revision `1248`/headless shell `156.0.8078.4`. See `docs/verification.md` and
`AGENTS.md` for the durable procedure and guardrails.
