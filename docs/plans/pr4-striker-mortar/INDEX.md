# PR 4 — Striker & Mortar (plan hub)

Goal: land issue #83 PR 4 as small, reviewable slices so a partner changes which shots are safe, which lanes can be crossed, and whether a mistake can be recovered — without regressing current `main` Striker-vs-Striker play.

Tracker: https://github.com/ratatwiskr/toybox-tanks/issues/83 (`Refs #83`, never `Fixes`/`Closes`).  
Base at plan time: `main` @ `b8c34ea` (PR 3 / #91 merged).  
Detailed source spec: [`../../PR-4-Spec-Striker-and-Mortar.md`](../../PR-4-Spec-Striker-and-Mortar.md) (decision register + full rationale). This plan folder is the implementation guidance; the spec remains the detailed reference.

## Read first (every session)

1. [`COMMON.md`](./COMMON.md) — invariants, defaults, file map, hazards, verification.
2. The active slice plan below.
3. `AGENTS.md`, `docs/progress.md`, `docs/architecture.md`, `docs/verification.md`, ADR 0006.

Do not start from memory. Confirm base SHA / working tree before coding; if base moved, recheck assumptions.

## Slice order

| #   | Plan                                                                              | Outcome                                                                                                         | Behavior change                  |
| --- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| 01  | [Foundation & blast refactor](./01-foundation-and-blast.md)                       | Chassis/loadout plumbing, ids/ownership cleanup, shared `explodeBlast`, golden replay + contact-matrix baseline | None (Striker == current player) |
| 02  | [Mine rework](./02-mine-rework.md)                                                | Stock/limit/lay rules, shootable armed mines, warning/fuse, chain LOS/order, events                             | Yes (accepted #83 rules)         |
| 03  | [Mortar sim](./03-mortar-sim.md)                                                  | Tap/hold gesture, direct round, arc/lob, landing, cooldown, discard/reset                                       | Yes (new chassis)                |
| 04  | [Input, loadout, HUD, menus, bridge](./04-input-loadout-ui.md)                    | `?tanks=`, Tanks screen/menu entries, HUD model, touch mapping, test bridge                                     | Yes (UI + controls)              |
| 05  | [Rendering, art, catalogue, docs, evidence](./05-rendering-art-catalogue-docs.md) | Canvas feedback, Mortar SVG/fallback, visual scenes, docs/ADR, release evidence                                 | Visual/docs only                 |

Each slice leaves the game playable and `npm run verify:fast` green. Do not pull the next slice's scope forward except the refactors named in that slice.

## Session workflow (for agents)

- **Fresh session:** read `COMMON.md`, then the active slice plan, then relevant source/tests.
- **Branch:** if on `main`, create a feature branch before editing (e.g. `pr4-striker-mortar` or a slice branch). Do not commit on `main`.
- **Commits:** commit coherent slices locally as you go with `Refs #83` (never `Fixes`/`Closes`). Do not push/rewrite/merge without explicit authorization.
- **Audit trail:** tick checkboxes in the active slice plan file; keep notes factual (SHA, commands, exits). Update `docs/progress.md` only when current status/evidence actually changes (current-state only).
- **Handoff:** if blocked, write a git-ignored handoff under `.tmp/handoffs/` with exact context; prepare PR/issue drafts under `.tmp/github/`.

## Definition of done (whole PR)

- D1–D15 defaults implemented (or explicit owner overrides recorded).
- Striker+Striker no-mine play matches PR 3 baseline (golden replay).
- Contact matrix tests cover the spec table; new sim events are exhaustively handled.
- Menu/input/HUD/renderer/bridge updated; touch/gamepad/keyboard paths work through the same `Command` model.
- `docs/progress.md` not used for #49 routine updates except as AGENTS requires; PR 4 uses PR description + #83 tracker update (per issue rule). Update durable docs/ADR only where rules changed.
- Verification recorded with actual commands/results and NOT RUN hardware/platform items.
- Offline single HTML built and smoke-tested (`file://`).

## Open decisions (confirm on #83 before merge)

See [`COMMON.md#open-decisions`](./COMMON.md#open-decisions). Implement defaults; isolate numbers in the chassis/stat table so overrides are one-line changes.
