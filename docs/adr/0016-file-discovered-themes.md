# ADR 0016: Discover theme folders from files

Date: 2026-12-26
Status: Accepted

Related: issue #134, ADR 0015 (switchable theme folders and SVG overrides),
ADR 0002 (destructible cork), ADR 0004 (asset integration approach), ADR 0005
(SVG wall and cork artwork), ADR 0010 (status corrections).

## Decision

This ADR replaces the metadata parts of ADR 0015. Themes have no `theme.json`
and no manifest.

- Every subfolder of `content/themes/` is a theme candidate. Its folder name is
  the theme id. Ids use lowercase letters, digits, and hyphens and cannot be
  `default`.
- The Options Style label is derived from the folder id: split at hyphens and
  capitalize the first letter of each word. `example` becomes `Example`; custom
  spelling cannot be set separately.
- A theme folder must contain an `svg/` folder with at least one `.svg` file
  directly inside it. Files override built-in art by filename; omitted files
  come from `default`. A README is optional. Nested folders are not read.
- `svg/floor.svg` is optional and overrides the floor tile. Its root `width`
  and `height` must be equal positive numbers and set the repeat `tileSize`. Its
  `viewBox` must be a positive square. The default floor derives its tile size
  the same way from `src/assets/svg/floor.svg`, and the SVG root is sized to the
  tile before decode.
- Theme `colors` metadata is dropped. Theme colours are not implemented; adding
  them later needs a new decision about where their values live.

The rest of ADR 0015 still applies: eager hosted and single-file bundling,
shared validation in Vite config and the runtime registry, `VITE_STARTING_THEME`,
atomic theme preparation, no procedural artwork fallbacks, the SVG safety and
`viewBox` rules, optional tank layers with a required direct child
`<g id="turret">` layer, and the Style row and catalogue scenes. Theme changes
remain presentation-only.

## Consequences

- Adding a theme requires only a folder and SVG files. Copying the example
  folder and renaming it is enough.
- Invalid folder names, empty theme folders, unknown SVG filenames, unsafe or
  misaligned SVGs, and invalid floor sizes fail validation with named errors.
- A theme cannot choose a label that differs from its folder name. Renaming the
  folder changes both its id and its label.
