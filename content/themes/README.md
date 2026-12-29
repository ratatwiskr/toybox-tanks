# Themes

Themes change artwork only. They never change simulation values, collision,
weapon tuning, map data, or input rules.

Theme discovery uses files, not a metadata file. Every theme folder is embedded
in every build (hosted and single-file), so switching works offline with no
network request.

## Add a theme

Create a folder under `content/themes/` whose name is the theme id:

```text
content/themes/<id>/
  README.md            (optional)
  svg/<filename>.svg   (one or more overrides)
```

- There is no `theme.json` and no manifest. Do not add one.
- The folder name is the id. It must use lowercase letters, digits, and hyphens,
  and it must not be `default`.
- The Options **Style** row shows a label derived from the id. Split the id at
  hyphens and capitalize the first letter of each word: `example` becomes
  `Example`, and `toy-paint` becomes `Toy Paint`.
- The folder must contain an `svg/` folder with at least one `.svg` file
  directly inside it. Only files directly under `svg/` are read; nested folders
  are ignored.
- SVG files override the built-in art by filename. Copy filenames from
  `src/assets/svg/` or look them up in `src/render/asset-manifest.ts`; a few
  filenames differ from the asset id (P1 Mortar uses `tank-mortar.svg`, and P1
  Mortar shells use `shell-mortar.svg`). Anything not supplied comes from the
  built-in `default` theme. Direct shells also accept bounce-state overrides
  (`shell-player-bounced.svg`, `shell-p2-bounced.svg`,
  `shell-enemy-bounced.svg`); omit them to use the built-in bounced art, which
  carries a distinct bounce cue.
- `floor.svg` is the only filename that is not a built-in asset filename. Add
  `svg/floor.svg` to replace the floor tile. Its root `width` and `height` must
  be equal positive numbers; they set the tile repeat size. Its `viewBox` must
  be a positive square. Example:

  ```xml
  <svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 48 48">
    <rect width="48" height="48" fill="#d9cbb3"/>
  </svg>
  ```

  Omit `svg/floor.svg` to use the default floor. There is no colour metadata in
  theme files; theme colours are not implemented yet.

The checked-in `content/themes/example/` folder shows the full setup with a
README and two SVG overrides.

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
- The root `viewBox` must match the built-in asset with the same filename. This
  keeps the artwork aligned to the same tile, center, and rotation origin. For
  `floor.svg`, any positive square `viewBox` is allowed.

Tank art only additionally needs:

- A direct child `<g id="turret">` layer. It rotates separately for independent
  aim. Put it directly under `<svg>`, not inside another group.
- `#hull`, `#windup-key`, and `#clamps` are not required. All content that is
  not `#turret`, `#windup-key`, or `#clamps` becomes the hull. `#windup-key` and
  `#clamps` are optional animated overlays; omit them if the theme does not use
  them.
- `<defs>` is copied into every split layer, so gradients and filters still
  resolve. Give every id a unique name within the file. Inline menu/HUD icons
  are id-scoped automatically.
- Tank SVGs must not contain a `<style>` element. Tank art is also inlined as
  menu/HUD icons, where stylesheet rules would affect the whole page. Use
  presentation attributes or `style="..."` attributes instead.

Other assets (walls, cork, shells, props, effects, decals) are drawn as one image
at their built-in size and rotation and are never inlined, so any shapes,
gradients, nested groups, or `<style>` inside the safety rules are allowed.

## Runtime behavior

- The game prepares the complete new theme before applying it. The old theme
  stays visible while the new one loads.
- A failed switch keeps the old theme, restores the Style label, and shows a
  warning toast. If the starting theme cannot load, boot stops with a readable
  error.
- The Style choice lasts for the page session and is not saved.
