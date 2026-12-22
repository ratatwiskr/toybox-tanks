# Toybox Tanks — current progress

Updated: 2026-12-22

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Branch `feat/101-decoy-vehicle`: add Decoy, the fast unarmed support chassis that
lures enemy targeting (issue #101; ADR 0012).

- `src/sim/chassis.ts` adds the Decoy spec and `armed`/`lure` flags; existing
  chassis keep their behavior. Decoy drives and updates hull heading but ignores
  turret aim, turn, fire, and alt commands; `shoot()` and `altWeapon()` refuse
  unarmed chassis, so it creates no shells, mines, or arcs.
- Enemy targeting in `src/sim/enemies.ts` prefers an eligible lure over other
  players, then nearest as before, for sentry, roamer, bruiser bank/direct,
  lobber, and prankster. Vision, line of sight, ally blocking, shell ownership,
  friendly fire, and dead-target rules are unchanged.
- Rendering reuses the Striker hull without a turret, barrel, or aim guide; the
  HUD shows `DEC` with weapon readouts hidden; the Tanks screen adds a Decoy
  card with compact short-screen CSS; the touch Mine button stays hidden.
- Added `tests/unit/decoy.test.ts` (TDD failing first before implementation) and
  updated chassis, loadout, HUD, renderer, Tanks-select, visual-scene,
  mobile-polish, bridge, and Playwright coverage. Added `decoy-lure`,
  `ui-hud-decoy`, `touch-landscape-decoy`, and `ui-tanks-compact` visual scenes
  and updated `ui-tanks` / `ui-tanks-solo`.
- Short landscape windows hide card icons on compact Tanks layouts and
  descriptions at very short heights; temporary captures confirmed the title,
  cards, and Done stay in the viewport.

## Next action

Owner: review the branch, playtest Decoy in co-op, solo, and horde (speed, lure
priority, dodging fired shells into allies, solo usefulness), compare the updated
visual scenes, and apply GitHub updates if wanted. Visible changes require a new
screenshot baseline after comparison and review (`npm run capture:visual:baseline`);
`docs/visual-catalogue/current/` was not refreshed here.

## Open items

- Decoy is a support chassis; solo is allowed but unarmed, relying on enemy
  friendly fire and the environment (ADR 0012).
- Physical mobile controls and listen/feel still need owner hardware playtesting.
- Browser matrix, full visual suite, and release suite were not run here; see
  Verification.

## Verification

Local evidence on 2026-12-22 (working tree on `feat/101-decoy-vehicle`; Node
`24.11.0` / npm `12.2.0`):

- Failing tests first: new Decoy unit tests failed before production changes.
- `npm run verify:fast` — exit 0 (format, lint, typecheck, unit tests).
- `npm run test:coverage` — exit 0 (coverage thresholds pass).
- `npm run maps:check` — exit 0 (campaign rooms and horde arenas valid).
- `npm run build` — exit 0 (hosted and context bundles).
- `npm run build:single` — exit 0 (single-HTML bundle).
- Focused Chromium e2e: `tests/e2e/mobile.spec.ts` and
  `tests/e2e/menu-session.spec.ts` passed using `--disable-gpu` and SwiftShader
  launch flags in a temporary `.tmp/` config; the default config's GPU process
  crashed in this sandbox before any page opened, so that first run failed on
  environment startup only.
- Temporary visual captures at desktop and compact landscape sizes reproduced
  Tanks clipping before the compact CSS fix; recaptures showed title, cards, and
  Done in viewport and the Decoy hull without turret or aim guide.
- Not run: full `verify` (`test:e2e`, `test:visual`, `test:release`), other
  browser projects, and CI.

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins in `package.json`).
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"` with Chromium
revision `1248`. See `docs/verification.md` and `AGENTS.md` for the durable
procedure and guardrails.
