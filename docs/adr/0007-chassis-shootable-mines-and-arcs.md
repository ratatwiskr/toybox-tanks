# ADR 0007: Chassis, shootable mines, and Mortar arcs (#83 PR 4)

Date: 2026-12-17
Status: Accepted

## Decision

Issue #83 PR 4 adds a per-player chassis choice (Striker or Mortar, default
`['striker','striker']`) without changing the generic `Command` shape. Tap/hold
charge, post-launch ground lock and gesture discard are sim-owned per-tank state
(`fireHeld`, `firePrev`, `groundLock`), not device-specific command fields.

- Mines are shootable by any shell once armed; unarmed mines stay inert. Each tank
  has one active mine with unlimited uses, remote detonation is restored, and a
  20 s self-destruct fuse applies. Chain scheduling uses the same pre-blast
  terrain/line-of-sight snapshot as damage. Blast radius is `MINE.blast`: nearby
  cork is destroyed, edge cork is chipped.
- Mortar has no direct shell. Every press/release lobs: a tap lands at `minRange`,
  a hold extends range. Launch and preview share one pure `arcLandingPoint`
  calculation. A Mortar cannot aim or fire while driving, and each launch (player
  or Lobber) locks its shooter to the ground for 1.25 s. Player arcs use
  mine-level blast; enemy Lobber poms keep their smaller chip blast. Mortar `alt`
  is disabled, and the touch mine button and HUD mine pips are hidden for it.
- The incoming-shot `pom-marker` is reused for the pre-launch preview with a P1
  blue / P2 orange ring and crosshair; Lobber markers stay red. The bomb sprite
  keeps a ground shadow and lift/zoom cue, and a cooldown ring shows the lock.
  Direct tank shells keep the bullet silhouette; Mortar arcs and Lobber poms use
  the mortar-round silhouette. Owner/enemy identity is carried by accent color;
  vehicle variants also differ by color. Stabilizer claws are a separate SVG
  layer shown only while locked/charging. No new audio was added for PR 4.

These adopt the owner's 2026-12-16/17 playtest decisions. They supersede the slice
03 tap-direct-shell decision and the initial D2/D3/D6/D8/D11 defaults in
`docs/plans/pr4-striker-mortar/COMMON.md`. Striker+Striker with no mines still
matches the PR 3 golden replay; room 9 was re-baselined solely because Lobber ground
lock changes that room's timing (rooms 1/5/19 are unchanged).

## Scope and limits

- One combat implementation: `explodeBlast` is shared by mines, poms and arcs, and
  landing math is not duplicated in the renderer. Adapters still emit the same
  `{x,y,turn,fire,aim?,alt?}` commands.
- Room geometry and order are unchanged; this decision is not a balance retune.
- Full rationale, the D1–D20 register and verification evidence live in issue #83
  and `docs/plans/pr4-striker-mortar/`; do not duplicate them here.

## Consequences

- Touch, HUD, keyboard and pad paths gate secondary weapons by chassis; tests
  follow the mine-level player blast and the 1.25 s ground lock.
- Pre-pivot and PR 3 rulesets remain on `main` and in git history for A/B comparison.
- Hardware feel, physical controllers and visual approval remain separate work.
