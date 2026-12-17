# PR4 — future ideas (rough concepts only)

**Do not implement these in PR4 slices.** Each item is a concept to flesh out in its own
issue/assignment after PR4, with its own plan, tests and owner decision. Nothing here is an
approved rule, asset, or acceptance criterion.

- **Audio pass:** give mine lay/warning/detonation and Mortar charge/launch/land actual
  sounds (`arc` events currently map to `null`). Decide whether it is one slice or split.
- **Drag-distance range:** if hold-duration feels awkward on a phone, consider making stick
  displacement set arc range instead of hold time. This changes `Command`/touch/sim mapping
  and would replace the slice 04b gesture contract — not a small tweak.
- **Additional vehicles / loadout combinations:** new chassis beyond Striker and Mortar,
  or rules limiting duplicates. Requires its own balance pass and maps review.
- **Map rebalancing for Mortar lanes:** any room layout or order change needs an explicit
  assignment (AGENTS.md) and a fresh golden replay baseline.
- **Distinct projectile art:** revisit a rocket/artillery-shell sprite only if the kept
  bomb sprite stays hard to read after slice 05's shadow/zoom work.
- **Hardware feel validation:** real phones/controllers and shared-keyboard rollover are
  separate validation work; automated touch/gamepad coverage is not a substitute.
