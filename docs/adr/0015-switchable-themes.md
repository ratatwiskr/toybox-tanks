# ADR 0015: Switchable theme folders and SVG overrides

Date: 2026-12-26
Status: Accepted

Related: issue #134, ADR 0002 (destructible cork), ADR 0004 (asset integration
approach), ADR 0005 (SVG wall and cork artwork), ADR 0010 (status corrections).

## Decision

Themes are folders under `content/themes/<id>/` with `theme.json`, a README, and
optional SVGs in `svg/` keyed by the built-in asset filename. Omitted files come
from the built-in `default` theme. The `default` id is reserved. Theme folders
change presentation only: they do not change simulation, collision, tuning, map
data, or input rules.

Every theme folder is embedded eagerly in hosted and single-file builds. The
build reads and validates theme folders with the shared pure validator in
`src/render/theme-validation.ts`; the runtime registry validates the same eager
globs, and an invalid theme fails startup. No runtime fetch, external resource,
or new dependency is added. `VITE_STARTING_THEME` selects the starting theme for
dev and builds; unset means `default`, and an unknown id fails the build with a
readable error. A starting theme that cannot load stops boot on a readable error
screen.

The floor tile moves from generated `floor-data` markup to
`src/assets/svg/floor.svg`. A theme may override it through
`{ "floor": { "file": "svg/floor.svg", "tileSize": <number> } }`. Any positive
square `viewBox` is accepted, and the SVG root width and height are rewritten to
`tileSize` before decode so the canvas pattern repeats at that size without
changing the world-anchored pattern origin. The default floor size and schema
version live in `src/render/theme-validation.ts`.

Procedural artwork fallbacks are removed from the renderer. Floor, wall, cork,
tank, shell, mine, bumper, gate, and effect artwork come only from prepared theme
SVGs; missing artwork draws nothing, while gameplay overlays, rings, aim guides,
pips, wrecks, and debug geometry stay canvas-drawn. This supersedes only the
procedural-fallback presentation statements in ADR 0004 and ADR 0005. The cork
gameplay contract in ADR 0002 and all existing asset geometry rules remain.

SVG flexibility is limited to what gameplay needs:

- The existing safety validation still rejects scripts, `foreignObject`,
  external references, CSS imports, and event handlers. Local `#fragment`
  references are allowed.
- Manifest asset SVGs keep the default asset's `viewBox` so art stays aligned to
  its tile, center, and rotation origin.
- Tank SVGs need a direct child `<g id="turret">` layer for independent aim.
  `#hull`, `#windup-key`, and `#clamps` are not required: all non-turret/key/clamp
  content becomes the hull, and the key and clamp overlays are optional. `<defs>`
  is copied into each split layer.
- Non-tank assets are drawn as one image at the manifest size and rotation, so
  their internal groups, shapes, gradients, and styles are unrestricted inside
  the safety rules. Inline HUD/menu icons scope their ids so local references keep
  working when markup repeats.

Runtime switching prepares the complete target artwork, including its floor and
all manifest SVGs, before applying renderer state synchronously. The old theme
stays visible during preparation. A failed switch keeps the old theme, restores
the Style label, and shows a warning toast. Rapid choices are last-choice-wins;
successful prepared themes are cached by id. The choice lasts for the page
session and is not persisted. Restart, room change, and retry keep the active
theme; switching while paused does not change the world. Options exposes a Style
row that cycles `Default` and theme labels through the standard button activation
path for keyboard, gamepad, mouse, and touch.

The visual catalogue includes an `svg-atlas` dummy-map scene per theme so every
bundled SVG can be checked on one screen. Catalogue captures remain
overwriteable development evidence under ADR 0001, not approved baselines.

## Consequences

- Adding a theme requires only a folder, metadata, and optional SVG overrides;
  invalid folders, filenames, viewBoxes, tank layers, and floor descriptors fail
  fast with named errors.
- Theme changes cannot silently fall back to a different drawing, so missing or
  invalid artwork is visible instead of hidden.
- Prepared artwork for each chosen theme stays in memory for the page session.
- Owners still extract fresh screenshot baselines with
  `npm run capture:visual:baseline` after comparing and reviewing visual changes.
