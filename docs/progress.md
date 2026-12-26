# Toybox Tanks — current progress

Updated: 2026-12-26

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Branch `feat/134-switchable-themes` (based on `main`): issue #134 "Switchable
themes", slices 1 and 2 combined into one local branch for a PR.

- Themes are discovered from files under `content/themes/<id>/svg/*.svg` with
  no `theme.json` or manifest (ADR 0016). The folder name is the id, the Style
  label is derived from it, and omitted SVGs inherit `default`.
  `content/themes/example` overrides the P1 Striker tank and wall SVGs and
  documents the discovery and SVG rules in its README.
- Eager hosted and single-file theme/SVG loading, shared validation in
  `src/render/theme-validation.ts` (also run from `vite.config.ts`), and
  `VITE_STARTING_THEME` with unset = `default` and unknown ids failing the build.
  Invalid themes fail validation with named errors.
- Floor artwork extracted to `src/assets/svg/floor.svg`. An optional theme
  `svg/floor.svg` accepts any positive square `viewBox`; equal positive root
  `width` and `height` set its repeat size. The root is sized before decode.
  Procedural artwork fallbacks were removed from the renderer; overlays, rings,
  guides, pips, wrecks, and debug geometry stay canvas-drawn.
- Options now has a **Style** row (`data-testid="style-toggle"`) cycling
  `Default` and theme labels. Switching prepares the whole theme first, applies
  atomically, keeps the old theme on failure with a warning toast, restores the
  label, and last choice wins. Successful packages are cached; the choice lasts
  for the page session; restart/room/retry keep it and a paused world is unchanged.
  A starting theme that cannot load stops boot with a readable error screen.
- SVG contract from ADR 0015: safety validation stays; manifest assets keep the
  default viewBox; tank SVGs need a direct child `<g id="turret">` layer; `#hull`,
  `#windup-key`, and `#clamps` are optional; inline icon ids use deterministic
  caller scopes and rewrite quoted ids, `url()` references, and local `href`s.
- Review fixes: runtime artwork lists derive from `ASSET_MANIFEST` (cork assets
  use a `cork` kind and `prop-bumper` is a sprite); floor geometry checks live in
  `validateFloorGeometry`; runtime theme config errors reach the boot error
  screen; a missing default SVG fails validation; the boot error screen omits
  its inert Main menu action; the unused `svgAssets` export is gone and the SVG
  loader e2e spec uses `createSvgAssetAdapter()`.
- Theme swap refinements: both theme READMEs point to `src/assets/svg/` and
  explain the P1 Mortar filenames; unused `fx-confetti.svg` and `fx-jack.svg`
  are removed; tank SVGs reject `<style>` elements with advice to use
  presentation or style attributes; unknown filenames suggest
  `src/assets/svg/`; inline icons strip single- or double-quoted root sizes;
  invalid themes are left out of the runtime theme list. Compact short-height
  Options (max-height 430px) tightens row spacing and button sizes so the Style
  row keeps the dialog inside the arena and viewport.
- Visual catalogue has an `svg-atlas` dummy map with all bundled SVGs, plus
  example-theme scenes and catalogue `theme` support through `bridge.setTheme`.
  `tests/e2e/themes.spec.ts` covers switching, rapid last-choice-wins, paused
  world equality, restart/room persistence, touch, and the atlas; the single-file
  release spec covers `file://` switching with no network requests.

## Next action

Owner: review branch `feat/134-switchable-themes`, create the combined PR from
`.tmp/github/issue-134.md`, and apply GitHub/PR updates. Because this is a visual
change, extract a fresh screenshot baseline with
`npm run capture:visual:baseline` after comparing and reviewing the new Style
row, `svg-atlas`, and example-theme catalogue scenes.

## Open items

- Full `test:e2e`, `verify`, `test:release`, and `test:browsers` were not run
  locally; only the focused checks below were run. CI is authoritative.
- Local browser checks used a temporary sandbox Chromium flags config, removed
  after the runs.
- Boot failure when a starting theme cannot decode is implemented, but only
  build-time validation failure of an unknown starting theme was executed; no
  browser test injects a decode failure at boot.
- No screenshot baseline capture or visual comparison was run; the development
  catalogue remains untouched.
- Physical gamepad activation and physical touch hardware were not checked;
  keyboard, mouse, synthetic touch tap, and the synthetic pad button flow use the
  standard button path.

## Verification

Local evidence on 2026-12-26 (working tree on `feat/134-switchable-themes`;
workspace Node `24.11.0` / npm `12.2.0`):

- `npm run verify:fast` — exit 0 after the review fixes and theme swap
  refinements (format, lint, typecheck, all unit tests, including theme
  validation/registry, inline icon scoping, tank SVG validation, SVG geometry,
  floor, renderer, bridge, and visual scene tests).
- Focused Chromium checks after the compact Options fix with a temporary
  sandbox-flags config (removed after the run): full
  `tests/e2e/immersive-geometry.spec.ts` and `tests/e2e/mobile-layout.spec.ts`,
  plus `tests/e2e/themes.spec.ts -g "taps the style toggle"` — exit 0. Other
  browser, visual, and release suites were not rerun after those changes.
- `VITE_STARTING_THEME=missing npm run build:single` — exit 1 with readable
  `Unknown VITE_STARTING_THEME "missing"` error naming available styles.
- `VITE_STARTING_THEME=example npm run build:single` — exit 0; a temporary
  Chromium check (removed after the run) confirmed boot shows `Example` in the
  Options Style row and can switch to `Default`.
- `npm run dev -- --port 5199` — started without the Vite config-loader
  warning (stopped by timeout). The Vite config import chain now uses explicit
  `.ts` extensions, and `tsconfig.base.json` sets `allowImportingTsExtensions`.
- `npm run build` — exit 0.
- `npm run build:single` — exit 0; `dist-single/index.html` is 6,164,709 bytes.
  The before/after size and full check list are in `.tmp/github/issue-134.md`.
- Focused Chromium checks with temporary sandbox-flags configs (removed after
  the runs): `tests/e2e/themes.spec.ts` — exit 0; focused `tests/e2e/smoke.spec.ts`
  options/sound tests — exit 0; focused `tests/e2e/menu-layout.spec.ts` options
  rows/Back tests — exit 0; `tests/release/single.spec.ts` including `file://`
  style switch — exit 0. `tests/e2e/themes.spec.ts` and
  `tests/release/single.spec.ts` were rerun after switching to file-discovered
  themes — exit 0.
- Not run: full `test:e2e`, `test:release`, `test:browsers`, `verify`,
  `maps:check` (no map changes), visual capture/comparison, non-Chromium
  browsers.

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins in `package.json`).
Chromium is available under `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
See `docs/verification.md` and `AGENTS.md` for the durable procedure and
guardrails.
