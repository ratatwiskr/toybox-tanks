# Documentation map

Use this index to find only the document you need. Keep docs short and evergreen:
link to the authoritative source instead of copying volatile detail. Do not write
counts or numbers that can go stale (rooms, arenas, enemies, scenes, sounds,
tests, files), current branch/PR/version state, commit SHAs, or tuning values in
guidance.
Frozen records in `docs/history/` are exceptions.

## Authority order

1. GitHub issues, pull requests, and check runs — live branch/PR/CI/deployment state.
2. `docs/progress.md` — local branch snapshot, verification, blockers, next action.
3. `AGENTS.md`, `docs/architecture.md`, `docs/verification.md`, and `docs/adr/` —
   durable rules, contracts, and settled decisions.
4. `docs/history/` — frozen past evidence and rationale; not a task queue.

## Active documents

| Document                                                   | Use it for                                                             |
| ---------------------------------------------------------- | ---------------------------------------------------------------------- |
| [AGENTS.md](../AGENTS.md)                                  | Durable agent rules, invariants, permissions, and workflow guardrails. |
| [progress.md](progress.md)                                 | Current branch work, next action, and actual verification evidence.    |
| [architecture.md](architecture.md)                         | Dependency direction, simulation contract, module map, and guardrails. |
| [verification.md](verification.md)                         | Commands, what they prove, browser limits, and manual hardware checks. |
| [development-workflow.md](development-workflow.md)         | Screenshot capture, compare, and report procedure.                     |
| [visual-catalogue/README.md](visual-catalogue/README.md)   | Development screenshot checkpoint rules.                               |
| [audio.md](audio.md)                                       | Audio assets, replacement rules, event contract, and playback policy.  |
| [pages.md](pages.md)                                       | GitHub Pages deployment and live smoke checks.                         |
| [context-build.md](context-build.md)                       | Readable silent model-context build and review workspace.              |
| [backlog.md](backlog.md)                                   | Deferred features; not authorized without a separate assignment.       |
| [visual-references/README.md](visual-references/README.md) | Inactive owner-approved reference area.                                |
| [history/README.md](history/README.md)                     | Frozen historical records and retrieval commands.                      |

## ADR index

ADRs record decisions. Do not rewrite accepted ADRs; add a new ADR and link both
records.

| ADR                                                     | Topic                                          |
| ------------------------------------------------------- | ---------------------------------------------- |
| [0001](adr/0001-visual-gate-pending.md)                 | Visual regression gate stays pending           |
| [0002](adr/0002-destructible-cork.md)                   | Destructible cork and its gameplay contract    |
| [0003](adr/0003-shell-shell-collision.md)               | Shell-shell collision neutralizes both shells  |
| [0004](adr/0004-asset-integration-approach.md)          | Asset integration approach                     |
| [0005](adr/0005-svg-art-for-walls-and-cork.md)          | SVG wall and cork artwork                      |
| [0006](adr/0006-one-hit-default-ruleset.md)             | One-hit default ruleset                        |
| [0007](adr/0007-chassis-shootable-mines-and-arcs.md)    | Chassis, shootable mines, and Mortar arcs      |
| [0008](adr/0008-shared-revive.md)                       | Shared revive                                  |
| [0009](adr/0009-bulwark-bumper.md)                      | Bulwark chassis and hull-facing bumper         |
| [0010](adr/0010-current-state-clarifications.md)        | Status corrections for earlier ADRs            |
| [0011](adr/0011-bulwark-deflection-clearance.md)        | Bulwark deflection clears the tank circle      |
| [0012](adr/0012-decoy-chassis-lure.md)                  | Decoy chassis and lure targeting               |
| [0013](adr/0013-any-vehicle-triggers-mines.md)          | Any vehicle triggers mines; Prankster clears   |
| [0014](adr/0014-customizable-controls.md)               | Customizable controls and tank movement scheme |
| [0015](adr/0015-switchable-themes.md)                   | Switchable theme folders and SVG overrides     |
| [0016](adr/0016-file-discovered-themes.md)              | Themes discovered from folders and files       |
| [0017](adr/0017-easy-mode-and-friendly-fire-options.md) | Session easy mode and friendly-fire options    |

## Look up current facts in the source

| Need                                         | Authoritative source                                           |
| -------------------------------------------- | -------------------------------------------------------------- |
| Rooms, horde arenas, map symbols, validation | `src/sim/maps.ts`, `src/sim/map-data.ts`, `npm run maps:check` |
| Player chassis, tuning, loadout, locks       | `src/sim/chassis.ts`, `src/sim/bulwark.ts`                     |
| Enemy kinds and tuning                       | `src/sim/kinds.ts`, `src/sim/enemy-registry.ts`                |
| Gameplay constants                           | `src/config.ts`                                                |
| Easy mode and friendly-fire session rules    | `src/sim/rules.ts`, ADR 0017                                   |
| Screenshot scenes and view kinds             | `tests/visual/catalogue-support.ts`                            |
| Audio assets and event mapping               | `src/audio/assets.ts`, `src/audio/events.ts`                   |
| Test-bridge scenarios and API                | `src/test-bridge.ts`                                           |
| Scripts and verification order               | `package.json`                                                 |
| Render asset data                            | `src/render/asset-manifest.ts`, `src/render/assets.ts`         |
| Support matrix and checks                    | `docs/verification.md`                                         |
