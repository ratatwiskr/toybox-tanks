# Horde mode — 2026-12

> **Historical record.** Frozen 2026-12-22; not current instructions.
> Current state: [../progress.md](../progress.md) · Index: [README.md](README.md)

## Summary

Issue #107 horde mode merged through PR #108 (commit `2ae482f`, parent
`c65040d`). Detailed working-state notes moved out of `docs/progress.md` when
issue #104 work started on the current branch.

## Delivered scope

Branch `feature/add-horde-mode` (Refs #107) added horde mode:

- `src/sim/horde.ts`, horde arenas and gate validation in `src/sim/maps.ts`,
  `World.runKind`/`World.horde`/`World.gates`, wave-end co-op revive, horde
  menu/level-select/HUD/banner, audio cues, gate rendering, test-bridge horde
  scenarios, visual scene `horde-gates`, and unit coverage (commits `dcda6db`,
  `4492f9e`).
- Committed `3a4c171`: horde vehicles are solid and push each other apart with
  no collision damage; spawn plans round-robin across at least two active gates
  in short bursts; horde sentries step clear of gate entries; moving enemies
  steer around allies; direct enemy fire holds while an ally blocks the shot
  line. Horde map validation's unreachable-spawn check is simplified, and
  `gateCountForMap` replaces duplicate gate-count helpers in `main.ts` and
  `level-select.ts`.
- Final working-tree slice: the same solid vehicle collision, ally steering,
  and ally-blocked fire hold apply in campaign too (no collision damage); horde
  arena 4 `Bumper Yard` adds a rubber-bumper-heavy layout. Durable rules
  updated in `AGENTS.md` and `docs/architecture.md`.

## Verification recorded then

Local evidence on 2026-12-21 (Node `24.11.0` / npm `12.2.0`):

- `npm run verify:fast` — exit 0 (format, lint, typecheck, 62 files / 651 tests).
- `npm run test:coverage` — exit 0 (sim thresholds pass).
- `npm run maps:check` — exit 0 (20 rooms, 4 horde arenas checked).
- Browser suites and full `npm run verify` were not run.
