# ADR 0017: Session easy mode and friendly-fire options

Date: 2026-12-30
Status: Accepted

## Decision

Options exposes two session rule controls:

- **Friendly fire** cycles `On → Off → Self-hit → Freeze`. `On` keeps ADR 0006
  lethal teammate fire. `Off` lets same-faction shells pass through and keeps
  same-faction blasts harmless. `Self-hit` applies a would-be friendly hit to the
  shooter instead. `Freeze` applies a short control lock to the shooter instead;
  the duration lives in `src/sim/rules.ts`. Blasts follow the same redirect rule
  for their owner.
- **P1 help** and **P2 help** cycle `Off → 2 hits → 3 hits → Invulnerable` per
  player. Multi-hit players lose one HP per qualifying hit with hit feedback;
  `Invulnerable` players keep their HP and stay alive, also with hit feedback.

The default ruleset stays ADR 0006 (`Off` help, friendly fire `On`). The options
are session settings stored in `World.rules` and passed to new worlds. Changing
Options during a paused session updates the live world without replacing it;
restart resets world state while keeping the session rules.

## Consequences

- ADR 0006 remains the default; this decision adds optional overrides.
- Same-faction direct shell contacts share one eligibility helper between sweep
  resolution, shell-priority limits, and Bulwark deflection; blasts use the same
  policy inside the shared blast path.
- Freeze is simulation state on the tank, not a `Command` field. It blocks
  movement, aim, and fire for players and pauses enemy brains.
- Rendering shows remaining-hit pips for multi-hit tanks, a shield cue for
  invulnerable tanks, and a ring while frozen.
