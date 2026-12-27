# Night Workbench visuals, shell trails, and visual option toggles — implementation plan

Status: plan only. No production code, theme assets, or tests were changed.

Related artifacts:

- `prototypes/26-12-26_dark_theme/` — Claude prototype handoff (theme SVGs,
  bounced-shell defaults, `renderer-changes.patch`, preview HTML, sprite sheet).
- `.tmp/github/issue-146.md` — issue #146 analysis and base port plan
  (git-ignored draft).
- Fixes issue #146 while adding presentation-only toggles for the new visuals.

## 1. Goal

Port the night-workbench visuals from the prototype, especially shell trails,
and let the player or the active theme switch optional presentation effects on
and off. Options must stay presentation-only: no simulation, collision,
hitbox, tuning, map, input, determinism, or test-bridge state changes.

The prototype contains these visual features:

| Feature                    | Where it lives in the prototype                                | Notes                                                                                                                    |
| -------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Shell trails               | `renderer.ts` in `renderer-changes.patch`                      | Renderer-side `WeakMap<Shell, point[]>`, up to 16 points, 3 px spacing, owner/enemy fire color, puffs and line segments. |
| Bounced-shell art          | 3 new manifest ids (`shell-*-bounced`) + `drawShell` selection | Replaces the white bounce ring when `shell.bounces > 0`.                                                                 |
| Larger shell art           | `sizeTiles` 0.4 -> 0.65 for direct shells                      | 16 px -> 26 px visual against a 6 px collision diameter.                                                                 |
| Dark-floor overlays        | `haloStroke` helper and color changes                          | Aim guides, Bulwark bank telegraph, wreck label text. Changes every theme today because ADR 0016 has no theme colours.   |
| Night Workbench theme pack | 42 SVGs under `content/themes/night-workbench/svg/`            | Full art override plus floor (`160x160` tile); needs bounced ids to exist before it validates.                           |

## 2. Recommendation in one paragraph

Implement visuals first, behind an explicit renderer options object with
constants and defaults. Expose the switches in Options as small on/off rows
(session-only at first, like Style). Keep theme folders art-only, as ADR 0016
requires. Add optional theme defaults only if the owner later wants a theme to
preset or disable a visual; that needs a new ADR because it changes ADR 0016's
"no theme metadata" rule. Recommended first scope: shell trails on by default,
halo guides on by default, bounced art driven by art files, and two Options
rows (`Trails`, `Halo guides`) so both can be turned off without changing the
theme.

## 3. Presentation options design

Add a small plain-data type and defaults, for example
`src/render/visual-options.ts`:

```ts
export type VisualOptions = {
  readonly shellTrails: boolean;
  readonly haloGuides: boolean;
};
export const DEFAULT_VISUAL_OPTIONS: VisualOptions = {
  shellTrails: true,
  haloGuides: true,
};
```

Rules:

- The renderer receives the active options on each render (or through a
  `setVisualOptions` method). `render` stays a read-only pass over world state.
- Options affect drawing only. They never enter `World`, `Command`, or any sim
  step, and they do not change snapshot output other than the chosen test
  option.
- Trail history is renderer cosmetic state. Turning trails off clears it, so
  turning them back on does not show stale ghost paths. World restart/room
  change already drops trails because shell objects are replaced.
- A shell with no sprite image does not draw a trail (keeps the "missing art
  draws no artwork" rule). Decide this before writing tests; the preview draws
  the trail even when the shell image is missing.
- Bounce art and shell art size are art/manifest decisions, not a boolean
  renderer option, unless the owner asks for per-theme sizes. The current
  manifest has one global `sizeTiles` per asset id.
- Halo guide colors stay presentation constants. If high-contrast overlays
  become theme-dependent, that needs the new ADR described in section 7.

## 4. Options UI

Current Options markup is built in `src/main.ts` (`optionsContent()` plus
`mountOptions()`):

- Add rows next to `Style` for the enabled switches, with stable test ids:
  - `Trails` -> button `data-action="trails"` `data-testid="trail-toggle"`,
    label `Trails on` / `Trails off`, `aria-pressed`.
  - `Halo guides` (or `Guide halos`) -> `data-testid="halo-toggle"`, same
    pattern.
  - Use plain `wood-btn wood-btn-small` buttons so keyboard, gamepad, mouse,
    and touch keep the standard activation path.
- Keep the option state in the application layer next to `selectedThemeId`:
  - Session-only by default (matches Style: survives restart, room change,
    pause, and retry; resets on reload). Do not persist unless the owner asks;
    persistence would use a new versioned storage key like
    `src/input/bindings.ts`.
  - Opening Options over a paused session keeps the world and paused state
    unchanged; toggling redraws only.
- Make sure the Options dialog keyboard focus order tests are updated
  (`tests/e2e/smoke.spec.ts`) and the options rows still stack without
  overflow (`tests/e2e/menu-layout.spec.ts`).
- Decide whether the rows are static markup like Sound/Style or appended in
  `mountOptions()`; mounting keeps markup small and matches the other dynamic
  rows, but the static rows give a single source of truth for tests.
- If the owner prefers one master toggle instead of separate rows, make one
  `Effects` row that drives both booleans. Two rows give clearer control of
  trail cost and overlay contrast.

## 5. Implementation slices (in order)

Ordering note: the night-workbench theme folder fails build validation until
the three bounced-shell ids exist in `ASSET_MANIFEST`, so slice 1 must land
before slice 4.

### Slice 1 — Bounced-shell built-ins and manifest

- Add `src/assets/svg/shell-player-bounced.svg`, `shell-p2-bounced.svg`,
  `shell-enemy-bounced.svg` from the prototype (identical to the direct shells)
  or distinct default bounce art if the owner wants the default bounce cue to
  stay visible.
- Add the three ids flat in `src/render/asset-manifest.ts` (`kind: 'sprite'`;
  `sizeTiles` 0.65 with the direct shells, or keep 0.4 by decision).
- Extend `SpriteArtId` in `src/render/renderer.ts`.
- Update `tests/unit/svg-loader.test.ts` and `tests/e2e/svg-loader.spec.ts` for
  the new ids and viewBox/palette checks.
- Do not apply `renderer-changes.patch` directly: its manifest hunk nests the
  new entries inside `shell-enemy`.

### Slice 2 — Renderer visual options and trails

- Add the `VisualOptions` type/defaults and wire it through
  `createRenderer`/`render` and the callers in `src/main.ts`,
  `src/test-bridge.ts`, and tests.
- Implement `drawShell` changes:
  - trail history per shell (spacing, cap, fade, owner/enemy colors) behind
    `shellTrails`;
  - bounced art selection (`shell.bounces > 0`) with the ring decision from
    section 6;
  - trail skip when image is missing;
  - trail clear on disable.
- Move magic numbers (max trail points, spacing, radii, alpha, colors) into
  named renderer constants so tuning stays in one place.
- Update renderer tests asserting old behavior:
  - aim guide stroke `#17688980` (3 tests);
  - enemy telegraph `#d61f3f`;
  - white bounce ring radius 5;
  - the missing shell image test.
- Add unit tests for: trail on/off, trail point cap and spacing, trail clear
  on toggle off, missing-image skip, bounced art selection for wall bounce and
  Bulwark deflection, and no world mutation.

### Slice 3 — Halo overlays and label contrast

- Add `haloStroke` and the dark-floor overlay colors behind `haloGuides`:
  aim guides, Bulwark bank telegraph, wreck labels.
- Keep the default-theme behavior readable when the option is off (old colors).
- Update renderer tests and add on/off assertions.
- Confirm the placeholder rule: when `haloGuides` is off, the renderer uses the
  previous colors exactly.

### Slice 4 — Options toggles

- Add the rows and test ids in `src/main.ts`, the session option state, and the
  action handlers.
- Pass the options into every render path, including the test bridge render.
- Keep test-bridge state bounded: either expose a small setter for
  test/catalogue use or read options from the app state; never leak mutable
  world state.
- Update e2e tests:
  - keyboard focus order and activation (`smoke.spec.ts`);
  - options layout (`menu-layout.spec.ts`, `immersive-geometry.spec.ts` if row
    count affects geometry);
  - style rows still work; toggle values survive pause/restart/room change and
    reset on reload.
- Update visual catalogue: add option-off scenes to compare with defaults.

### Slice 5 — Night Workbench theme assets

- Copy `content/themes/night-workbench/svg/` (42 files: all built-in SVGs
  including `floor.svg` plus the three bounced overrides) and add an optional
  README.
- Decide whether to strip the `<metadata><c2pa:manifest>` blocks (~325 KB of
  ~427 KB) to keep hosted and single-file builds compact.
- Theme tanks omit `#windup-key` and `#clamps`; check in play whether the
  missing key/clamp feedback is acceptable or request matching layers.
- Add checked-in validation tests (`theme-validation.test.ts`) and registry
  tests (`themes.test.ts`): label `Night Workbench`, floor tile 160, all
  overrides accepted, omitted-art fallback rules.
- Add catalogue scenes: `theme-night-workbench-options`,
  `theme-night-workbench-svg-atlas`, `theme-night-workbench-coop`, plus a
  bounced-shell scene and a visible shell-trail scene. Trails need more than
  one render with a moving shell; confirm the capture fixture can render frames
  after deterministic ticks or add a fixture.

### Slice 6 — Docs and evidence

- `docs/architecture.md`: Themes section mentions bounced-shell manifest ids
  and optional theme SVG basenames; Modules table lists the visual-options
  module if added.
- `content/themes/README.md`: mention the new optional bounced-shell filenames
  if they are valid theme overrides (they are once built-ins exist).
- `docs/progress.md`: local evidence only after implementation.
- Regenerate `dist-context` from source with `npm run build:context`; do not
  hand-edit the artifact.
- Screenshot baseline reminder: visual changes affect shells, aim guides,
  telegraphs, wreck labels, and the Options screen. After comparison and
  review, the owner runs `npm run capture:visual:baseline`.

## 6. Open owner decisions

1. **Which options are toggles?** Trails only, trails + halo guides, a single
   `Effects` master toggle, or also bounce cue / shell size? (Shell size and
   bounce art are manifest/art decisions today.)
2. **Defaults:** should trails be on by default for all themes, or only for
   Night Workbench? Same question for halo guides.
3. **Theme presets:** should a theme be able to set default options? That
   changes ADR 0016 ("no theme.json and no manifest") and needs ADR 0017 plus
   shared validation in `src/render/theme-validation.ts` and `vite.config.ts`.
   Recommended later step, not first scope.
4. **Persistence:** session-only like Style, or persisted versioned local
   storage like control profiles? Session-only is the smallest change.
5. **Bounce cue:** removing the white ring breaks the default theme cue because
   the default bounced SVGs are identical to normal shells. Options: distinct
   default bounced art, keep the ring as a fallback, or accept no cue in the
   default theme.
6. **Shell art size:** accept global 0.65 tiles (26 px art vs 6 px collision
   radius diameter) or keep 0.4 and accept smaller theme shells?
7. **Rubber bumper prop reflections:** they increment `bumperBounces`, not
   `bounces`, so they get no bounced art today. Include `bumperBounces > 0`?
8. **Trail state:** keep the renderer-side `WeakMap` from the prototype, or
   move trail state to a sim-owned effect? (Backlog lists tank tracks as
   deferred; these are shell trails.) Also confirm skipping trails when the
   shell image is missing.
9. **Theme cleanup:** strip C2PA metadata, accept missing key/clamp layers, and
   decide whether the prototype folder is committed.

## 7. Optional theme options enhancement (only if wanted)

If toggles should be theme-driven instead of purely global:

- New ADR recording a minimal, validated theme options file (for example
  `content/themes/<id>/options.json`), superseding only ADR 0016's
  no-metadata rule. Keep theme colour metadata out unless separately decided.
- Shared schema in `src/render/theme-validation.ts`: known boolean keys only,
  unknown keys fail with a named theme error; eager bundling in
  `src/render/themes.ts`; same validation in `vite.config.ts`.
- Precedence: explicit player choice (session) > theme default > app default.
  A tri-state (`Default`/`On`/`Off`) avoids hiding the theme's choice.
- Tests: validation accepts/rejects options files, boot and switch apply
  defaults, player overrides survive room changes, no runtime fetch or external
  resource.

## 8. Verification plan for the implementing branch

- `npm run verify:fast` (format, lint, typecheck, unit tests).
- Focused Chromium specs: `tests/e2e/smoke.spec.ts` options/focus tests,
  `tests/e2e/themes.spec.ts`, `tests/e2e/svg-loader.spec.ts`,
  `tests/e2e/menu-layout.spec.ts` options layout,
  `tests/release/single.spec.ts` offline switching.
- `VITE_STARTING_THEME=night-workbench npm run build:single` and
  `npm run build` to prove theme validation and bundle size.
- Compare affected visual scenes (options default/off, aim guide, telegraph,
  wreck, shells/bounced shells, trails, Night Workbench scenes) and inspect
  actuals and diffs.
- Defer full `verify`, `test:e2e`, `test:release`, and `test:browsers` to CI
  unless full local evidence is needed; report what was not run.
- Reminder: this branch is visual; after comparison and review the owner must
  extract a fresh baseline with `npm run capture:visual:baseline`.
