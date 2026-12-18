# 01 — Sim revive rules (TDD)

**Goal:** define and implement revive state/rules in the sim with tests locking the PR 5 decisions.

## Depends on

Nothing. Start by refreshing `docs/progress.md` to current post-merge state (PR 4 merged as #92 / `1517da5`) before adding PR 5 evidence.

## Work

1. **Types/config**
   - Add revive tuning constants (`hold`, `range`, `protection`, charge count) in `src/config.ts`.
   - Add `reviveUsed: boolean` to `World` and `reviveProgress: number` to `Tank` (`src/sim/types.ts`), initialized in `createTank`/`createEmptyWorld`/map population.

2. **Damage/protection rule**
   - Update `damage()` to no-op when `tank.invuln > 0` (protection window) while preserving "no post-hit invulnerability" by ensuring only revive sets `invuln`.
   - Do not make protected tanks non-targetable for projectile/collision resolution; shells/blasts still resolve/consume, only the HP/loss effect is blocked.
   - Update stale tests/comments that assert invuln is ignored (`tests/unit/combat.test.ts`, `world` tests, renderer test names/comments as needed).

3. **Revive system**
   - Add a small pure sim function (either in `world.ts` or new `src/sim/revive.ts`) that:
     - gates on co-op + `state === 'playing'` + exactly one alive/one dead player + `!reviveUsed`;
     - computes center distance;
     - accumulates/pauses `reviveProgress` on dead tank;
     - completes at `hold` threshold;
     - applies completion reset (see COMMON) and sets `reviveUsed = true`.
   - Call it in `stepWorld` after player movement/commands and before enemy/projectile resolution (or an equally explicit, tested point). Do not advance when not playing.

4. **Outcome ordering**
   - Keep `evaluateOutcome()` defeat condition as "all players dead".
   - Ensure revive cannot resurrect after defeat commit; ensure same-tick defeat-over-victory still passes.
   - Add tests for: reviver dies during hold (defeat), revive completes before lethal hit same step (protected), protection expires then lethal hit.

5. **Lifecycle/reset**
   - `createWorld`/retry path already fresh world: confirm `reviveUsed/progress` reset.
   - `commitOutcome` clears shells/mines/poms/effects as today; also clear revive progress (and keep used flag irrelevant because room will be reloaded).
   - `discardGestures` unchanged.

## Tests (write first)

- `tests/unit/combat.test.ts`: damage blocked by active protection; no invuln set by normal hit.
- `tests/unit/world.test.ts` or new `tests/unit/revive.test.ts`: range/hold/pause/resume/one-charge/solo/room-reset/defeat-ordering.
- Existing tests updated only where semantics intentionally changed.

## Done when

- Revive rules pass focused tests.
- `npm run verify:fast` green.
- No command/input/rendering changes required for this slice.
