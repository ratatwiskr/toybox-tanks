# Iron Curtain Steppe theme

A 1996 real-time-strategy-inspired steppe palette for Toybox Tanks. It overrides
the enemy tanks, the Mortar and Bulwark player variants, the bumper and horde
gate props, shells, poms, mines, effects, and floor decals from issue #149.

The folder name gives the id `iron-curtain-steppe`; the Options **Style** row
shows **Iron Curtain Steppe**. Omitted assets (floor, wall, cork, Striker and
other enemy hulls, and bounced direct shells) come from the built-in `default`
theme. Tank SVGs keep the required direct child `<g id="turret">` layer and the
optional empty winding-key layer; they use presentation attributes only.

The Mortar SVGs use the open-top self-propelled-gun silhouette, and the Lobber
SVG uses the finned rocket-launcher silhouette. The `fx-spark.svg` and
`fx-poof.svg` art from the issue was drawn for a 128-unit box; it is scaled to
the default 160-unit `viewBox` so theme validation keeps the asset aligned.
