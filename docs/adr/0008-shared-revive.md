# ADR 0008: Shared revive (#83 PR 5)

Date: 2026-12-18
Status: Accepted

## Decision

Issue #83 PR 5 gives co-op one recoverable mistake per room without adding a
button or changing `Command` (`x,y,turn,fire,aim?,alt?`). Revive is an automatic
proximity hold, owned entirely by the simulation:

- One shared charge per room (`World.reviveUsed`). Only co-op with exactly one
  living and one dead player, while `playing`, can spend it. Solo never revives.
- The living partner accumulates `Tank.reviveProgress` while within
  `CONFIG.reviveRange` (36 px center-to-center) of the wreck for
  `CONFIG.reviveHold` (1.5 s). Leaving range pauses progress; re-entry resumes
  it. Progress resets on room load/retry/outcome completion, not on pause or
  focus loss.
- The dead tank stays visible as a non-solid, non-targetable wreck at its death
  pose. It does not block movement, shells, poms, mines, blasts, or aim.
- Completion restores the tank at the wreck pose with full HP and a fresh
  magazine, clears motion/charge/ground-lock/cooldown/gesture/hurt state, keeps
  its remaining mine stock and mine cooldown, and sets `invuln` to
  `CONFIG.reviveProtection` (0.5 s). Both players' progress is cleared and the
  charge is marked spent.
- Protection is a damage gate only: `damage()` no-ops while `invuln > 0`, but
  projectiles and blasts still hit and are consumed normally. Normal (non-revive)
  hits do not set `invuln`, preserving the no-post-hit-invulnerability default.
  A protected tank is still controllable and targetable.
- Revive is evaluated after player movement and commands, before enemy AI,
  mines, shells, and poms in the same fixed step. Later damage in that step can
  still kill either tank. Same-tick defeat over victory and one-time outcome
  commits are unchanged; a true both-dead state never revives.
- A room can clear with one player dead; the next room loads both alive with a
  fresh charge. Retry remains shared and reloads the room in under a second.

The wreck shows a partner-colored progress ring and a live `OUT · REVIVE` HUD
hint only while a charge is available; protection uses the existing invuln cue.
Cleared/next-room copy says tanks are "ready" rather than "repaired", because
repair now happens on room load and not on clear. No new controls, input state,
or gameplay geometry were added for readability.

## Scope and limits

- Exactly one authored room, `Second Chance`, is appended after `Prank Alley`;
  existing room names, grids, and order are unchanged. It passes map validation
  in both modes and teaches close-range cooperation without being a free win.
- `CONFIG.reviveChargesPerRoom` documents the one-charge rule; the world stores
  the consumed state as a boolean rather than a count.
- This does not adopt wall-slam damage, a Pogo/bouncing-betty state machine,
  progress persistence, or a revive button. ADR 0006 remains the default combat
  ruleset.
- Full rationale, edge-case register, and verification evidence live in issue
  #83 and `docs/plans/pr5-shared-revive/`; do not duplicate them here.

## Consequences

- Protected tanks can absorb a hit that would otherwise disable them, so tests
  cover blast/shell consumption separately from HP loss and protection expiry.
- Visual and HUD states derive from world state only; the test bridge exposes
  copied `reviveUsed`/`reviveProgress` fields and deterministic scenes.
- Hardware feel, physical controllers, and visual approval remain separate work
  (ADR 0001).
