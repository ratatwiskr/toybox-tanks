# Issue #121 UX improvements (PR #123)

Frozen historical record (2026-12-23) of work merged into `main` as PR #123.
Current branch facts live in [../progress.md](../progress.md).

## Changes

- Fullscreen is an item in the top-most title and pause menus, with in-place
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

## Verification (2026-12-23, branch `feat/121-ux-improvements`)

Workspace used Node `24.11.0` / npm `12.2.0`.

- `npm run verify:fast` — exit 0 (format, lint, typecheck, unit tests).
- `npm run maps:check` — exit 0 (campaign rooms and horde arenas valid; only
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
  launch flags. Not diagnosed as environment-specific or product code.
- Playtest-fix follow-up on 2026-12-23: `npm run verify:fast` — exit 0; Chromium
  e2e with the temporary sandbox config — `menu-layout.spec.ts` all passed,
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
