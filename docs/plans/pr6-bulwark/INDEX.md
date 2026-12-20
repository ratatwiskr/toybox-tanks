# PR 6 — Bulwark against a readable threat (plan hub)

Goal: land issue #83 PR 6 as small reviewable slices. A third chassis, Bulwark,
adds a readable 90° hull-front bumper that deflects one direct shell from any
party, then shows a 3.5 s cooldown. Bulwark has no mines, fires shells that do
not bounce off walls, and keeps 100 px/s speed. It must fit the one-hit co-op
ruleset without changing the `Command` shape, the default loadout, or the
existing rooms.

Tracker: https://github.com/ratatwiskr/toybox-tanks/issues/83 (`Refs #83`, never
`Fixes`/`Closes`).
Base at plan time: `main` @ `46cb60a` (includes merged PR 5 / #93 at `23c57a7`,
#94/#95, #96, and dependency bumps).

## Read first

1. [`COMMON.md`](./COMMON.md) — locked constraints, settled rule decisions,
   sim state, hazards, files, and verification.
2. The active slice plan.
3. `AGENTS.md`, `docs/progress.md`, `docs/architecture.md`,
   `docs/verification.md`, ADR 0006/0007/0008.

Do not start from memory. Confirm base SHA and working tree before coding.
Owner decisions are settled at the top of `COMMON.md` (hull facing, no mines,
direct shells only, any party including own shells, no speed reduction,
Bulwark-fired shells have no wall bounce). Resolve the remaining recommended
defaults there before slice 01. `docs/progress.md` may
be stale relative to `main`; refresh it only with actual current-state evidence
in the relevant slice.

## Slice order

| #   | Plan                                                               | Outcome                                                                                                       |
| --- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| 01  | [01-sim-bulwark.md](./01-sim-bulwark.md)                           | Hull heading in sim plus bumper facing/contact/reflection/budget/cooldown/ownership/ordering, with TDD tests. |
| 02  | [02-loadout-input-ui-bridge.md](./02-loadout-input-ui-bridge.md)   | Bulwark chassis plumbing, Tanks screen, input/HUD, test bridge and snapshot fields.                           |
| 03  | [03-rendering-catalogue-docs.md](./03-rendering-catalogue-docs.md) | Shield/cooldown visuals, art fallback, visual catalogue, ADR 0009, docs, evidence and PR draft.               |

Each slice leaves the game playable and `npm run verify:fast` green. Do not pull
a later slice's scope forward except the refactors named in that slice.

## Definition of done

- Bulwark works for P1, P2, solo, mixed and duplicate pairs. Free chassis swap
  between rooms still works; default loadout remains Striker/Striker.
- Issue #83 PR 6 rules are defined by tests and ADR 0009: 100 px/s (not slowed),
  Striker magazine/gap/recharge, no mines, Bulwark-fired shells with zero wall
  bounces, passive 90° hull-facing bumper, one deflection from any party then
  3.5 s cooldown.
- Facing reference, deflection path, bounce budget/zero-bounce shell split,
  ownership, simultaneous contacts, revive interaction and reset behavior are
  settled before coding and covered by tests.
- Only direct shells qualify (from any party, including own after grace);
  Mortar arcs, Lobber poms, mines and blasts bypass the bumper. The `Command`
  shape is unchanged. No room is rebalanced, added, removed or reordered.
- ADR, architecture/README/verification updates where durable contracts change;
  visual scenes added or updated and compared before replacing catalogue output;
  PR draft and tracker update text prepared locally (no GitHub writes).
- Verification evidence records tested SHA, commands, exits, artifacts and
  hardware checks that were **NOT RUN**.

## Notes

- This folder is durable implementation guidance, like the PR 4 and PR 5 plan
  folders. Do not create per-PR progress files outside normal docs rules.
- Room rebalance for one-hit play stays deferred until after PR 6, once Striker,
  Mortar and Bulwark all exist.
