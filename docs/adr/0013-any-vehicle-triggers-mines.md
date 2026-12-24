# ADR 0013: Any vehicle triggers armed mines; Prankster clears its own mine

Date: 2026-12-24
Status: Accepted

Related: ADR 0006 (one-hit default ruleset), ADR 0007 (chassis, shootable mines,
and Mortar arcs), issue #124.

## Decision

Issue #124 applies full friendly-fire contact rules to mine proximity triggers.

- Armed mines trigger on proximity to any living tank regardless of faction,
  including the planter, teammates, and allied enemies. Arming mines stay inert
  to proximity and shells; dead wrecks do not trigger. Blast damage and
  shell-mine triggers already follow the full friendly-fire rules. Owner grace
  applies only to direct shells, not mines.
- A stationary player planter stays inside the trigger radius until the mine
  arms and self-detonates; remote detonation stays owner-only by `ownerId`.
- A Prankster clears its own mine after laying: it retreats directly away for
  the arming duration, then patrol and flee paths avoid cells that come within
  mine clearance of its own live mines. It does not gain general mine-avoidance
  AI for ally or player mines, so full friendly fire still lets allied mines
  trigger it.

## Consequences

- Any vehicle can trigger any armed mine, matching the one-hit friendly-fire
  ruleset.
- Tests cover same-faction proximity, arming inertness, dead wrecks, moving
  planter clearance, and Prankster self-preservation.
- No visual change, map order change, or tuning change.
