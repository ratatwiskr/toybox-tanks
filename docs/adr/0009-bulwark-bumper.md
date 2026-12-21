# ADR 0009: Bulwark chassis and hull-facing bumper (#83 PR 6)

Date: 2026-12-20
Status: Accepted

## Decision

Issue #83 PR 6 adds a third chassis, Bulwark, with no new `Command` fields or
input buttons. It keeps Striker's 100 px/s movement, 2-shell magazine, 0.35 s
firing gap, and 1.1 s per-shell recharge, but has no mines (`mineStock: 0`;
`alt` ignored) and fires direct shells that never bounce off permanent walls.

- **Hull facing:** player hull heading lives in simulation state as
  `Tank.hullAngle`, starts at `-π/2` (up), and follows actual movement using
  `MIN_BODY_TURN_DISTANCE`. Standing still, pausing, or a blocked move keeps the
  last heading. `Tank.angle` remains independent turret aim and never turns the
  bumper. Hull art and collision read the same sim heading; enemy hull
  presentation is unchanged.
- **Bumper:** alive Bulwarks have a passive 90° front arc (`±π/4` around
  `hullAngle`, inclusive) and a 3.5 s cooldown (`Tank.bumperCooldown`). It
  qualifies only direct shells (`Shell` entities) from any party, including
  teammate shells and own shells after the existing owner grace, subject to the
  normal `canHit` rules. Mortar arcs, Lobber poms, mines, and all blast damage
  bypass the bumper. A dead wreck cannot deflect.
- **Bounce budget:** direct shells carry `maxBounces` (1 for Striker and enemy
  shells, 0 for Bulwark-fired shells) and `bounces` (starts at 0). A permanent
  wall removes a shell when `bounces >= maxBounces`; otherwise it reflects and
  increments both `bounces` and `world.bounces`. Only a shell with
  `bounces === 0` can be deflected, and a deflection sets `bounces = 1`, so
  ordinary shells lose their wall bounce and Bulwark shells can never gain one.
  A shell is deflected at most once.
- **Reflection:** the bumper is a flat plate with normal
  `(cos(hullAngle), sin(hullAngle))`, not a radial normal from the contact
  point. Deflection preserves speed, `id`, `owner`, `faction`, and `age`;
  separates the shell along the normal by `CONFIG.separationEpsilon`; consumes
  remaining travel in the same fixed step under the existing bounded
  earliest-contact rules; and never changes ownership or `maxBounces`. It emits
  the existing `ricochet` effect at contact, a `Bumper · <id>` log entry,
  `{ type: 'bumper', id }`, and existing bounce audio feedback. `world.bounces`
  is not incremented.
- **Cooldown and ordering:** only a successful deflection starts the 3.5 s
  cooldown. While cooling down, front hits resolve as normal (lethal at 1 HP)
  without refreshing the timer. Cooldown advances in fixed steps, freezes while
  paused, resets on new world/room/retry and on revive completion, and does not
  block a revived tank's ready bumper. Shell-shell cancellation runs before
  advance; terrain ties and earlier mines keep their existing priority; the
  cooldown state itself limits one deflection per fixed step. A deflected shell
  cannot cancel mid-step; cancellation resumes on the next step.
- **UI and presentation:** the Tanks screen offers Striker, Mortar, and Bulwark
  with three-column keyboard navigation. Bulwark hides the touch Mine button
  and HUD mine pips and keeps the normal optional hold-fire setting. HUD reuses
  the existing cooldown meter and aim-tooltip copy for bumper ready/cooldown.
  The renderer draws a P1/P2 ready arc and dim cooldown/progress arc centered on
  `hullAngle` (never `Tank.angle`), omits it on wrecks, and draws layered
  `tank-bulwark-p1`/`tank-bulwark-p2` split SVGs with the wide front reflector
  bumper, keeping the distinct procedural heavier hull as fallback when layers
  are unavailable. Deflected shells keep the existing spent-bounce ring.

## Scope and limits

- Default loadout remains `['striker', 'striker']`; solo uses P1. `?tanks=`
  accepts Bulwark in either slot, including duplicate pairs.
- No campaign room is added, removed, reordered, or rebalanced in this PR. Room
  rebalance for one-hit play remains deferred until after PR 6.
- No wall-slam damage, multi-HP trading, darts, progress persistence, deflection
  aim preview, new controls, or new audio assets are added.
- Full rationale, rule register, and slice plans live in issue #83 and
  `docs/plans/pr6-bulwark/`; do not duplicate them here. This PR does not update
  `docs/progress.md` because roadmap #49 work records evidence in PR text.

## Consequences

- Deflection cadence (3.5 s cooldown, 90° arc) and hull-facing control feel
  need owner playtesting on real hardware; automated tests lock the mechanics
  but cannot judge balance or readability in live rooms.
- Development visual-catalogue scenes (`bulwark-ready`, `bulwark-deflect`,
  `bulwark-cooldown`, `ui-hud-bulwark`, `touch-landscape-bulwark`) are evidence
  for review, not approved regression baselines.
- Hardware checks (two physical pads, phone touch feel, shared-keyboard
  rollover, real Safari/iOS) remain separate work under ADR 0001.
