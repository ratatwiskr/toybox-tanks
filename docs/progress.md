# Toybox Tanks — current progress

Updated: 2026-12-28

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Branch `feat/146-night-workbench-trails` (based on `main`): issue #146 "Theme:
night workbench including trails".

- Added the Night Workbench theme folder (`content/themes/night-workbench/svg/`)
  with its README. It overrides every built-in SVG, including the floor tile and
  distinct bounced direct-shell art. The C2PA metadata blocks from the prototype
  SVGs were stripped to avoid bundle bloat.
- Added built-in bounced direct-shell assets (`shell-player-bounced.svg`,
  `shell-p2-bounced.svg`, `shell-enemy-bounced.svg`) with a distinct star-burst
  bounce cue. `drawShell` selects bounced art from `shell.bounces > 0` and no
  longer draws the old white ring. Direct-shell and bounce art sizes live in
  `src/render/asset-manifest.ts`.
- Added renderer-side shell trails (owner/enemy fire colors, capped history,
  cleared when off, skipped when shell art is missing, drawn beneath every shell
  sprite) and dark-floor halo overlays for aim guides, Bruiser telegraphs, and
  wreck labels.
- Added presentation-only `VisualOptions` (`shellTrails`, `haloGuides`, both on
  by default) in `src/render/visual-options.ts`, passed through
  `Renderer.setVisualOptions` and the test bridge.
- Options now has `Trails` (`data-testid="trail-toggle"`) and `Guide halos`
  (`data-testid="halo-toggle"`) rows. Choices are session-only, survive restart
  and reopen, and do not change paused world state.
- Tightened short-height compact Options spacing in `src/mobile.css` so the two
  added rows keep the 844x390 immersive dialog inside the arena and the
  640x300 Options panel inside the viewport.
- Catalogue scenes for the Night Workbench theme, shell trails, trail off, and
  guide halos on/off live in `tests/visual/catalogue-support.ts`; catalogue
  capture supports `visualOptions` and warm render ticks. The owner refreshed
  `docs/visual-catalogue/current/` before this follow-up.
- Docs updated: `docs/architecture.md`, `docs/verification.md`,
  `content/themes/README.md`. `.prettierignore` ignores `prototypes/` so
  untracked handoff HTML does not fail `format:check`. The stale prototype
  implementation plan was removed; git keeps it.

## Decisions taken (owner can override)

- Visual option toggles are global and default on, not theme metadata. Theme
  folders stay art-only per ADR 0016; theme presets would need a new ADR.
- Bounce state uses manifest art; rubber bumper prop reflections
  (`bumperBounces`) do not trigger bounced art because only wall/Bulwark bounces
  increment `bounces`.
- Trails are renderer-side cosmetic `WeakMap` state, cleared when the option is
  turned off; missing shell art draws no trail. All trails draw before shell
  sprites so a later trail cannot cover an earlier shell.
- Halo guides change aim guide, telegraph, and wreck-label colors (including the
  horde return hint alpha) globally when on; turning the toggle off restores the
  previous colors.
- The Night Workbench tank SVGs do not include optional `#windup-key` or
  `#clamps` layers. Prototype artifacts other than the removed plan stay
  untracked.
- Theme-owned presentation settings (for example color tokens) are deferred and
  need a new ADR amending ADR 0016's art-only theme contract.

## Next action

Owner: push the branch, including the compact Options layout fix, so CI can
rerun; post the PR body draft from `.tmp/github/pr-147.md`; review the visual
changes, compare affected catalogue scenes (Options, shells/trails, bounced shells
in both themes, guide halos on/off, Night Workbench scenes), and extract a fresh
screenshot baseline with `npm run capture:visual:baseline`.

## Open items

- The owner's catalogue refresh predates the distinct default bounced art, the
  guide-halos scenes, and the trail draw-order fix. Its `shell-trails` scenes
  were captured in the defeat state because the fixture had no living tanks;
  the fixture now keeps a living player and enemy so warm ticks stay in
  `playing`. Visual comparison and a new catalogue capture were not run in this
  follow-up.
- New catalogue scenes and the warm render capture path were typechecked and
  registered; the full visual capture command was not run.
- Full `test:e2e`, `verify`, `test:release`, and `test:browsers` were not run.
  CI is authoritative.
- Live-room readability of trails, larger shell art against the collision radius,
  and the bounce cue in both themes need owner playtesting. Physical gamepad and
  touch hardware checks were not run.

## Verification

Local evidence on 2026-12-28 (working tree on `feat/146-night-workbench-trails`;
workspace Node/npm differ from the Volta pins in `package.json`):

- `npm run verify:fast` — exit 0 (format, lint, typecheck, unit tests).
- Focused Chromium smoke tests for both visual-option tests — exit 0 under a
  temporary config adding
  `--no-sandbox --use-gl=swiftshader --enable-unsafe-swiftshader`; the temporary
  config was removed after the run.
- After the compact Options spacing fix, focused Chromium runs under a temporary
  sandbox-flags config (removed after the runs):
  `tests/e2e/immersive-geometry.spec.ts` and `tests/e2e/mobile-layout.spec.ts`
  (`expanded fallback` and all `floating zones, resting sticks and gutters`
  cases) — 7 passed; focused `tests/e2e/menu-layout.spec.ts` options/Back tests
  and `tests/e2e/smoke.spec.ts` options tests — 13 passed.
- `npm run verify:fast` after the fix — exit 0.
- Earlier evidence on 2026-12-27 (before this follow-up): `npm run build:single`,
  `npm run build`, and `VITE_STARTING_THEME=night-workbench npm run build:single`
  exited 0. Focused Chromium runs under a temporary config that added
  `--no-sandbox --use-gl=swiftshader --enable-unsafe-swiftshader` (removed after
  the runs) covered the theme and SVG loader specs, the option toggle rows, and
  the single-file theme switch.
- Not run: `maps:check` (no map changes), `test:coverage`, full `test:e2e`,
  `test:release`, `test:browsers`, full `verify`, visual capture/compare.

## Environment

Sandbox Node and npm differ from the Volta pins in `package.json`. Chromium is
available under `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
See `docs/verification.md` and `AGENTS.md` for the durable procedure and
guardrails.
