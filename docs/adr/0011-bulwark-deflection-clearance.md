# ADR 0011: Bulwark deflection clears the tank contact circle

Date: 2026-12-22
Status: Accepted

Related: ADR 0009 (Bulwark chassis and hull-facing bumper); issue #109.

## Decision

Correct the reflection and separation contract in ADR 0009 for oblique and
overlapping front contacts. The bumper keeps the flat-plate normal
`(cos(hullAngle), sin(hullAngle))` when that reflection sends the shell clear of
the tank's shell-expanded contact circle (`tank.r + shellRadius`). When the
flat-plate reflection would point the shell back into that circle, or when the
tank moved or was pushed onto the shell so the contact starts inside the circle,
the bumper reflects across the contact radial normal instead. In both cases the
shell is placed on the contact radial direction just outside the contact circle
by `CONFIG.separationEpsilon`, preserving speed and ownership. The eligibility,
bounce-budget, cooldown, and feedback rules from ADR 0009 stay unchanged.

A successful front-arc deflection must leave the shell moving away from the
tank, so the same shell cannot re-hit the tank in the same fixed step and kill
the Bulwark after the bumper event.

## Consequences

- Eligible front contacts can no longer produce a bumper event and same-step
  damage to the Bulwark.
- Head-on and inward flat-plate deflections keep the existing direction; grazing
  edge contacts and contacts that begin inside the tank circle use the radial
  path and leave the circle outward.
- `resolveBumperDeflection` in `src/sim/bulwark.ts` owns this pure geometry and
  is unit-tested directly.
