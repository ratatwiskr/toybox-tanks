# PR 5 — Shared revive and a second authored room (plan hub)

Goal: land issue #83 PR 5 as small reviewable slices so co-op can recover one mistake per room without turning death into a soft state.

Tracker: https://github.com/ratatwiskr/toybox-tanks/issues/83 (`Refs #83`, never `Fixes`/`Closes`).  
Base at plan time: `main` @ `1517da5` (PR 4 / #92 merged).

## Read first

1. [`COMMON.md`](./COMMON.md) — locked rules, decisions, invariants, file map.
2. Active slice plan.
3. `AGENTS.md`, `docs/progress.md`, `docs/architecture.md`, `docs/verification.md`, ADR 0006/0007.

Do not start from memory. Confirm base SHA / working tree before coding. `docs/progress.md` is stale after PR 4 merge and must be refreshed in slice 01.

## Slice order

| #   | Plan                                                     | Outcome                                                                     |
| --- | -------------------------------------------------------- | --------------------------------------------------------------------------- |
| 01  | [01-sim-revive-rules.md](./01-sim-revive-rules.md)       | Revive state, hold/progress/protection, outcome ordering, tests.            |
| 02  | [02-rendering-ui-bridge.md](./02-rendering-ui-bridge.md) | Wreck/progress/protection visuals, HUD/overlay text, test bridge/scenarios. |
| 03  | [03-room-catalogue-docs.md](./03-room-catalogue-docs.md) | One appended authored room, visual catalogue, docs/ADR/progress/PR draft.   |

## Definition of done

- Shared revive works in co-op only: one charge per room, ~1.5 s hold in range, visible progress ring, ~0.5 s protection.
- Range, interruption, wreck collision, actions during protection, and outcome ordering are defined by tests and ADR.
- Room clear/next room restores both; retry remains shared and under 1 s.
- Second authored room is appended (existing rooms/order unchanged) and passes `maps:check`.
- `npm run verify:fast` green per slice; `CI=1 PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run verify` green before handoff; browsers/visual evidence per `docs/verification.md`.

## Notes

- Keep this folder as durable implementation guidance. Do not create per-PR progress files outside the normal docs rules.
- User confirmed PR 4 merged to main; do not reopen PR 4 work.
