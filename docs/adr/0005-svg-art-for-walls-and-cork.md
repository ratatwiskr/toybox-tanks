# ADR 0005: SVG wall and cork artwork for #58 A2

Date: 2026-11-30
Status: Accepted

Related: issue #58, ADR 0002 (destructible cork), ADR 0004 (asset integration approach).

## Decision

For issue #58 A2, draw permanent walls from `wall.svg` and destructible cork from `cork-3.svg`, `cork-2.svg`, and `cork-1.svg`, selected by `hitsRemaining` (3, 2, and 1). Destroyed or zero-hit cork remains absent with no shadow. This supersedes only the procedural-only presentation decision in ADR 0002; every gameplay contract in that record remains in force.

Artwork is presentation-only. Draw sizes come from `ASSET_MANIFEST.sizeTiles`. Wall art is tiled across rectangular wall bounds instead of being stretched to them, so the synthetic `40 × 160` motion fixture does not distort a single tile face. Cork SVG faces keep the procedural face footprint (about 37/40 of a tile vertically), and their grain and damage paths follow the existing procedural coordinates. Collision rectangles, cork durability, shell behavior, effect timing, and progression are unchanged. Each asset falls back independently to the existing procedural drawing when validation or decoding fails, with one warning listing the failed ids.

SVGs are bundled through the eager raw glob and decoded once. There is no runtime fetch, user-provided SVG, external resource, or new dependency. The hosted and single-file releases continue to work offline.

## Visual review

The owner approved the wall art on 2026-11-30. After the cork-footprint correction, the owner approved the cork damage states on 2026-11-30 from updated screenshots and playtesting. A saved development screenshot alone is not approval; here the owner explicitly reviewed the captures and playtested the game.
