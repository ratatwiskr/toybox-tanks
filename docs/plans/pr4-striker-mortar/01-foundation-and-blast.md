# 01 — Foundation & blast refactor (no behavior change)

**Goal:** make PR 4 easy to build by landing the neutral refactors first. End state: Striker+Striker plays identically to current `main`; code has chassis plumbing, stable ids, and one blast path.

## Scope

- Add `src/sim/chassis.ts` (ChassisId/Loadout/CHASSIS table). Striker values reference existing CONFIG values.
- Extend `createWorld(index, mode, loadout?)` defaulting to `['striker','striker']`. Add `tank.chassis` (null for enemies). Keep spawn assignment deterministic (`p1 <- loadout[0]`, `p2 <- loadout[1]`, solo ignores `[1]`).
- Route player speed / shell speed / magazine / shot gap / shell recharge through chassis (Striker path = old values). Enemies unchanged (`KINDS`).
- Add tank fields needed later with neutral defaults: `fireHeld: null`, `firePrev: true`, `mines` stock initialized from chassis (Striker stock 2, but no new lay behavior yet except state). `ammo`/`ammoRecharge` semantics remain Striker-only.
- `Mine.owner` -> `ownerId: string`; add `world.nextPom`; make pom ids stable (`nextPom++`). Update all readers (`combat`, `enemies`, `renderer`, `test-bridge`, tests).
- Extract `explodeBlast(world, source)` and use it for mine blast and pom explosion. Preserve current behavior exactly (including current cork-chip radii/rules, current mine-chain no-LOS behavior for now? see note below).
- Add golden replay fixture/test (Striker+Striker, rooms 1/5/9/19, 20s scripted inputs, no mine key) captured from current base before edits.

## Behavior / decision note

This slice should be behavior-neutral. The spec assigns chain-LOS (D7) and pom->mine chaining (D11) as PR 4 rules; to reduce risk, keep current chain/occlusion semantics in this slice and change them in slice 02/03 with tests. The refactor must make that change a small diff (single blast function).

## Files

`src/sim/chassis.ts` (new), `src/sim/types.ts`, `src/sim/world.ts`, `src/sim/combat.ts`, `src/sim/poms.ts`, `src/sim/enemies.ts`, `src/render/renderer.ts`, `src/test-bridge.ts`, `src/presentation/body-heading.ts` (confirm MIN_BODY_TURN_DISTANCE still based on fastest chassis / Striker speed), relevant tests.

## TDD checklist

- Golden replay test added first and passes on base snapshot.
- `createWorld` loadout tests (default, explicit, solo ignores second).
- Striker chassis equals CONFIG legacy values.
- Pom ids remain unique after removals.
- Mine ownerId snapshot/logic tests updated.
- Existing combat/pom/world/contact-matrix tests still green; adjust only where structure changed, not semantics.

## Risks

- Refactor accidentally changes blast ordering. Mitigate by snapshotting current blast outcomes in tests before moving code.
- `body-heading` threshold: keep using Striker speed (fastest) so Mortar later still updates heading.

## Session workflow

- If on `main`, create a feature branch for PR 4 (or the assigned slice branch) before editing.
- Commit the slice locally with `Refs #83` (never Fixes/Closes). Small coherent commits.
- Update `docs/progress.md` only if current status/evidence actually changed; keep it current-state only.
- Tick the checklist below in this file before ending the session.

## Checklist

- [x] Golden replay fixture captured from base and committed
- [x] `src/sim/chassis.ts` + loadout plumbing + neutral tank fields
- [x] Mine `ownerId` + `world.nextPom` stable ids
- [x] `explodeBlast` extracted; behavior-neutral (tests/replay prove)
- [x] Focused tests + `npm run verify:fast` run (record SHA/command/exit)
- [x] No player-visible Striker+Striker behavior change

## Evidence (2026-12-15)

- Golden replay captured on base `471ca17` before refactor and committed as `ac7918d`;
  it passes before and after the refactor (rooms 1/5/9/19, 20s scripted inputs,
  no alt key).
- Final code commit `1b49cc9`, clean tree. `npm run verify:fast` exit 0 on
  `1b49cc9` (format, lint, typecheck, 50 files / 445 unit tests).
- Focused suite during implementation: `npx vitest run` over chassis, world,
  combat, poms, contact-matrix, test-bridge, renderer, visual-scenes, enemies,
  body-heading, wiring, and golden replay — exit 0 (12 files / 156 tests).
- NOT RUN: browser/e2e, visual capture, physical hardware. No visible Striker
  changes were introduced, so no visual-catalogue update was made.

## Done when

- `npm run verify:fast` green.
- No player-visible change in Striker+Striker manual/automated scenarios.
- `explodeBlast` is the only place that applies blast damage/cork chip/chain scheduling.
