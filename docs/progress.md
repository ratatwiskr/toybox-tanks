# Toybox Tanks — current progress

Updated: 2026-12-27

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
  with its README. It overrides every built-in SVG, including the `160x160` floor
  and distinct bounced direct-shell art. The C2PA metadata blocks from the
  prototype SVGs were stripped to avoid bundle bloat.
- Added built-in bounced direct-shell assets (`shell-player-bounced.svg`,
  `shell-p2-bounced.svg`, `shell-enemy-bounced.svg`), manifest ids at `0.65`
  tiles, and `SpriteArtId` entries. `drawShell` selects bounced art from
  `shell.bounces > 0` and no longer draws the old white ring.
- Added renderer-side shell trails (owner/enemy fire colors, capped history,
  cleared when off, skipped when shell art is missing) and dark-floor halo
  overlays for aim guides, Bruiser telegraphs, and wreck labels.
- Added presentation-only `VisualOptions` (`shellTrails`, `haloGuides`, both on
  by default) in `src/render/visual-options.ts`, passed through
  `Renderer.setVisualOptions` and the test bridge.
- Options now has `Trails` (`data-testid="trail-toggle"`) and `Guide halos`
  (`data-testid="halo-toggle"`) rows. Choices are session-only, survive restart
  and reopen, and do not change paused world state.
- Added catalogue scenes `theme-night-workbench-options`,
  `theme-night-workbench-svg-atlas`, `theme-night-workbench-coop`,
  `theme-night-workbench-trails`, `shell-trails`, and `shell-trails-off`.
  Catalogue capture supports `visualOptions` and `warmRenderTicks`.
- Docs updated: `docs/architecture.md`, `docs/verification.md`,
  `content/themes/README.md`. `.prettierignore` now ignores `prototypes/` so
  untracked handoff HTML does not fail `format:check`.

## Decisions taken (owner can override)

- Visual option toggles are global and default on, not theme metadata. Theme
  folders stay art-only per ADR 0016; theme presets would need a new ADR.
- Direct shell art is `0.65` tiles for every theme; bounce state uses manifest
  art, and rubber bumper prop reflections (`bumperBounces`) do not trigger
  bounced art because only wall/Bulwark bounces increment `bounces`.
- Trails are renderer-side cosmetic `WeakMap` state, cleared when the option is
  turned off; missing shell art draws no trail.
- Halo guides change aim guide, telegraph, and wreck-label colors globally when
  on; turning the toggle off restores the previous colors.
- The Night Workbench tank SVGs do not include optional `#windup-key` or
  `#clamps` layers. Prototype artifacts other than the implementation plan stay
  untracked.

## Next action

Owner: review the visual changes, compare affected catalogue scenes (Options,
shells/trails, bounced shells, aim/telegraph/wreck overlays, Night Workbench
scenes), and extract a fresh screenshot baseline with
`npm run capture:visual:baseline`. Create the PR and complete GitHub issue/PR
writes from `.tmp/github/`.

## Open items

- Visual comparison and the development catalogue refresh were not run. The
  existing checkpoint in `docs/visual-catalogue/current/` is unchanged and stale.
- New catalogue scenes and `warmRenderTicks` capture path were typechecked and
  registered, but the full visual capture command was not run.
- Full `test:e2e`, `verify`, `test:release`, and `test:browsers` were not run.
  CI is authoritative.
- Live-room readability of trails, larger shell art against the collision radius,
  and the removed white bounce ring in the default theme need owner playtesting.
  Physical gamepad and touch hardware checks were not run.

## Verification

Local evidence on 2026-12-27 (working tree on `feat/146-night-workbench-trails`;
workspace Node `24.11.0` / npm `12.2.0`):

- `npm run verify:fast` — exit 0 (format, lint, typecheck, 756 unit tests across
  70 files), including new renderer, manifest, theme validation, registry, test
  bridge, and visual fixture tests.
- `VITE_STARTING_THEME=night-workbench npm run build:single` — exit 0; single
  file output 6,273.32 kB.
- `npm run build` — exit 0; hosted and context artifacts built.
- `npm run build:single` — exit 0 (default starting theme).
- Focused Chromium runs used a temporary config (removed after runs) adding
  `--no-sandbox --use-gl=swiftshader --enable-unsafe-swiftshader` because the
  sandbox Chromium GPU process crashes before launch:
  - `tests/e2e/themes.spec.ts` and `tests/e2e/svg-loader.spec.ts` — 10 passed.
  - `tests/e2e/smoke.spec.ts` and `tests/e2e/menu-layout.spec.ts` filtered to
    option toggles, sound/options sharing, keyboard focus, options row layout,
    and bottom Back placement — 5 passed.
  - `tests/release/single.spec.ts -g "switches style from file"` — 1 passed.
- Not run: `maps:check` (no map changes), `test:coverage`, full `test:e2e`,
  `test:release`, `test:browsers`, full `verify`, visual capture/compare.

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins in `package.json`).
Chromium is available under `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
See `docs/verification.md` and `AGENTS.md` for the durable procedure and
guardrails.
