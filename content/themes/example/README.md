# Example theme

This folder is a working theme. It overrides Player 1's Striker tank and the wall
tile with a purple and slate palette. Everything else comes from the built-in
`default` theme.

## How this theme is discovered

- The folder name `example` is the theme id. The Options **Style** row shows
  **Example**.
- There is no `theme.json` and no manifest. A theme is just a folder under
  `content/themes/` with a `README.md` (optional) and an `svg/` folder.
- The folder name must use lowercase letters, digits, and hyphens, and must not
  be `default`. The label comes from the folder name: split at hyphens and
  capitalize the first letter of each word (`my-theme` becomes `My Theme`).
- `svg/` must contain at least one `.svg` file directly inside it. Only files
  directly under `svg/` are read.
- Files in `svg/` override built-in art by filename. Omit any file to keep the
  default art.
- To make a new theme, copy this folder, rename it to a new id, and edit the
  SVGs. No other file needs to change.

This example contains:

- `svg/tank-p1.svg` — the P1 Striker tank. It is a tank asset, so it keeps the
  direct child `#turret` layer and the optional key and clamp layers.
- `svg/wall.svg` — the wall tile. It is a non-tank asset, so it is drawn as one
  image.

## SVG requirements

Required for every SVG:

- The filename must match a built-in asset filename. Copy filenames from
  `src/assets/svg/`; some differ from asset ids (P1 Mortar is `tank-mortar.svg`,
  and its shell is `shell-mortar.svg`). `floor.svg` is the only other allowed
  filename.
- The root `viewBox` must match the built-in asset with the same filename. This
  keeps the art aligned to the same tile, center, and rotation origin.
- The file must pass the SVG safety check: no `<script>`, no `<foreignObject>`,
  no external `href` or `url()` references, no CSS `@import`, and no event
  handler attributes such as `onclick`. Local `#fragment` references are
  allowed.

Tank SVGs only:

- Tank SVGs need a direct child `<g id="turret">` layer for independent aim.
  Put it directly under `<svg>`, not inside another group.
- `#hull`, `#windup-key`, and `#clamps` are not required. All content that is
  not `#turret`, `#windup-key`, or `#clamps` becomes the hull. The key and clamp
  layers are optional animated overlays.
- `<defs>` is copied into every split layer, so gradients and filters resolve
  in each layer. Give every id a unique name within the file.
- Tank SVGs must not contain a `<style>` element. Tank art is also inlined as
  menu/HUD icons, where stylesheet rules would affect the whole page. Use
  presentation attributes or `style="..."` attributes instead.

Other assets (walls, cork, shells, props, effects, decals):

- They are drawn as one image at the built-in size and rotation and are never
  inlined. Any shapes, gradients, nested groups, or `<style>` inside the safety
  rules are allowed.

Optional floor:

- Add `svg/floor.svg` to replace the floor tile. Its root `width` and `height`
  must be equal positive numbers, and they set the tile repeat size. Its
  `viewBox` must be a positive square. Example:

  ```xml
  <svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 48 48">
    <rect width="48" height="48" fill="#d9cbb3"/>
  </svg>
  ```

- Omit `svg/floor.svg` to use the default floor.

See `content/themes/README.md` for the full rules and the
`VITE_STARTING_THEME` build setting.
