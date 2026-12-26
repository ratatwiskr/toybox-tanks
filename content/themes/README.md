# Themes

Themes change artwork only. They never change simulation values, collision,
weapon tuning, map data, or input rules.

Every theme folder is embedded in every build (hosted and single-file), so
switching works offline with no network request.

## Add a theme

Create a folder under `content/themes/` whose name is the theme `id`:

```text
content/themes/<id>/
  theme.json
  README.md
  svg/<same filenames as src/assets/svg>
```

`theme.json`:

```json
{
  "version": 1,
  "id": "my-theme",
  "label": "My Theme",
  "floor": { "file": "svg/floor.svg", "tileSize": 512 },
  "colors": { "player1": "#378ebb" }
}
```

- `version` must be `1`.
- `id` must use lowercase letters, digits, and hyphens. It must equal the folder
  name and must not be `default`.
- `label` is the name shown in the Options **Style** row.
- `floor` is optional. When present, `svg/floor.svg` must exist, `file` is
  always `svg/floor.svg`, and `tileSize` is the repeat size in logical pixels.
  The floor SVG may have any positive square `viewBox`; the image is sized to
  `tileSize`.
- `colors` is optional and reserved for slice 3. It is format-checked now
  (known keys `player1` and `player2`, values written as `#rrggbb`) and ignored
  at runtime until theme colours are implemented.
- Unknown fields fail the build.

SVG files override the built-in art by filename. Anything not supplied comes
from the built-in `default` theme.

## Build setting

`VITE_STARTING_THEME=<id>` sets the starting theme for `dev` and every build
script. Unset or empty means `default`. An unknown or invalid value fails the
build with a readable error.

Example:

```sh
VITE_STARTING_THEME=example npm run build:single
```

## SVG rules

The build checks every theme folder and file. Errors name the theme and file.

Required for every SVG:

- The file must pass the existing SVG safety check: no scripts, no
  `foreignObject`, no external `href`/`url()` references, no CSS `@import`, and
  no event-handler attributes. Local `#fragment` references are allowed.
- The filename must match a built-in asset filename. `floor.svg` is the only
  extra filename.
- The root `viewBox` must match the built-in asset with the same filename.
  This keeps the artwork aligned to the same tile, center, and rotation origin.
  For `floor.svg`, any positive square `viewBox` is allowed.

Tank art only additionally needs:

- A direct child `<g id="turret">` layer. It rotates separately for independent
  aim. Put it directly under `<svg>`, not inside another group.
- `#hull`, `#windup-key`, and `#clamps` are not required. All content that is
  not `#turret`, `#windup-key`, or `#clamps` becomes the hull. `#windup-key`
  and `#clamps` are optional animated overlays; omit them if the theme does
  not use them.
- `<defs>` is copied into every split layer, so gradients and filters still
  resolve. Give every id a unique name within the file. Inline menu/HUD icons
  are id-scoped automatically.

Other assets (walls, cork, shells, props, effects, decals) are drawn as one
image at their built-in size and rotation, so any shapes, gradients, nested
groups, or `<style>` inside the safety rules are allowed.

## Runtime behavior

- The game prepares the complete new theme before applying it. The old theme
  stays visible while the new one loads.
- A failed switch keeps the old theme, restores the Style label, and shows a
  warning toast. If the starting theme cannot load, boot stops with a readable
  error.
- The Style choice lasts for the page session and is not saved.
- `content/themes/example/` is a small working example that overrides one tank
  and the wall.
