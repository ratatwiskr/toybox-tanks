# ADR 0012: Decoy chassis and lure targeting

Date: 2026-12-22
Status: Accepted

Related: ADR 0007 (chassis, shootable mines, and Mortar arcs), ADR 0009
(Bulwark chassis and hull-facing bumper), ADR 0010 (status corrections and
source pointers), issue #101.

## Decision

Issue #101 adds the Decoy player chassis without new `Command` fields or input
buttons.

- **Chassis:** faster than Striker, with no turret and no weapons of any kind.
  `ChassisSpec.armed` is false, so the magazine and mines are empty, `alt` and
  `fire` are inert, and the sim ignores turret aim and turn input while still
  driving with the normal normalized movement and hull-heading rules. Exact
  tuning lives in `src/sim/chassis.ts`. The body reuses the Striker hull layer
  (with no turret layer) and the procedural Striker hull without its turret,
  barrel, or aim guide. The touch Mine button and HUD shell, mine, cooldown, and
  bumper readouts are hidden; the HUD shows `DEC` and an unarmed tooltip.
- **Lure targeting:** alive enemies that choose a player target (sentry, roamer,
  bruiser bank and direct targeting, lobber targeting, and prankster flee
  targeting) prefer an eligible lure chassis over non-lure players, then nearest
  as before. Eligibility is unchanged: sentry and roamer still require line of
  sight, lobber still uses vision, bruiser keeps its vision/line-of-sight
  behavior, and prankster still requires vision and line of sight. Dead lures
  do not attract. When more than one lure is eligible, the nearest is chosen.
  With no eligible lure, targeting is identical to the previous nearest-player
  rule.
- **Limits:** the lure adds no damage, projectile shielding, or redirection of
  committed shells, and it does not change shell ownership, `allyBlocksShot`,
  shell-shell cancellation, or friendly-fire rules. No new audio assets or SVG
  assets are added, no campaign or horde map changes, the default loadout stays
  Striker/Striker, solo still uses P1, and `?tanks=` accepts Decoy in either
  slot, including duplicates.
- **Co-op play pattern:** enemy direct fire still waits while an ally blocks the
  shot line. A Decoy can stand between enemies to draw aimed fire, then leave the
  line after the shot is fired; the shell continues on its committed path and can
  hit the enemy ally beyond. This is an emergent result of lure targeting and
  existing lethal friendly fire, not a scripted damage rule.

## Scope and limits

- The Tanks screen adds a Decoy card to the chassis row and keeps keyboard
  navigation across the row. Short landscape windows hide card icons on compact
  layouts and descriptions at very short heights so the title, cards, and Done
  action remain visible.
- This is not a campaign or horde rebalance. Decoy is a support chassis; solo is
  allowed but unarmed, so it relies on enemy friendly fire and the environment.
- No progress persistence, new controls, or new combat implementation is added.

## Consequences

- Existing loadouts without a Decoy keep the same enemy targeting and combat
  behavior; the Striker/Striker golden replay is unchanged.
- Automated tests lock speed, weaponless behavior, lure priority for every enemy
  kind, friendly-fire baiting, rendering, HUD, loadout parsing, and UI markup.
- Speed, lure strength, friendly-fire bait feel, and the Tanks layout at
  compact sizes need owner playtesting.
- Development visual scenes (`decoy-lure`, `ui-hud-decoy`,
  `touch-landscape-decoy`, and the updated `ui-tanks` / `ui-tanks-solo`) are
  evidence for review, not approved regression baselines.
